-- =====================================================================
-- Admin: dashboard, clienti con totale speso, spedizioni.
-- Giorni calcolati sul fuso Europe/Rome.
-- =====================================================================

-- Incasso netto di un ordine (pagato meno rimborsato), solo per ordini evasi.
CREATE OR REPLACE FUNCTION public._order_net_cents(o public.orders)
RETURNS integer LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN o.paid_at IS NOT NULL
    THEN GREATEST(0, COALESCE(o.amount_paid_cents, o.total_cents) - o.refunded_cents) ELSE 0 END;
$$;
REVOKE EXECUTE ON FUNCTION public._order_net_cents(public.orders) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_dashboard()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  tz constant text := 'Europe/Rome';
  today date := (now() AT TIME ZONE tz)::date;
  result jsonb;
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;

  WITH paid AS (
    SELECT o.*, (o.paid_at AT TIME ZONE tz)::date AS day, public._order_net_cents(o) AS net
    FROM public.orders o WHERE o.paid_at IS NOT NULL AND o.paid_at >= now() - interval '31 days'
  ),
  windows AS (
    SELECT
      COALESCE(sum(net) FILTER (WHERE day = today), 0) AS sales_today,
      COALESCE(sum(net) FILTER (WHERE day > today - 7), 0) AS sales_7,
      COALESCE(sum(net) FILTER (WHERE day > today - 30), 0) AS sales_30,
      count(*) FILTER (WHERE day = today) AS orders_today,
      count(*) FILTER (WHERE day > today - 7) AS orders_7,
      count(*) FILTER (WHERE day > today - 30) AS orders_30
    FROM paid
  ),
  days AS (SELECT generate_series(today - 29, today, interval '1 day')::date AS day),
  visits AS (
    SELECT (created_at AT TIME ZONE tz)::date AS day, count(*) AS n, count(DISTINCT visitor_id) AS uniq
    FROM public.site_visits WHERE created_at >= now() - interval '31 days' GROUP BY 1
  ),
  series AS (
    SELECT jsonb_agg(jsonb_build_object(
      'day', d.day,
      'revenue_cents', COALESCE((SELECT sum(net) FROM paid p WHERE p.day = d.day), 0),
      'orders', (SELECT count(*) FROM paid p WHERE p.day = d.day),
      'visits', COALESCE(v.n, 0),
      'visitors', COALESCE(v.uniq, 0)
    ) ORDER BY d.day) AS s
    FROM days d LEFT JOIN visits v ON v.day = d.day
  ),
  top AS (
    SELECT jsonb_agg(t ORDER BY t.quantity DESC, t.revenue_cents DESC) AS t FROM (
      SELECT oi.title, sum(oi.quantity)::int AS quantity, sum(oi.quantity * oi.unit_cents)::int AS revenue_cents
      FROM public.order_items oi JOIN paid p ON p.id = oi.order_id
      WHERE p.day > today - 30 AND p.status NOT IN ('refunded')
      GROUP BY oi.title ORDER BY 2 DESC, 3 DESC LIMIT 5
    ) t
  ),
  carts AS (
    -- carrello fermo da più di un'ora
    SELECT c.user_id, sum(c.quantity * pr.price_cents) AS value, max(c.updated_at) AS last_update
    FROM public.cart_items c
    JOIN public.product_variants pv ON pv.id = c.variant_id
    JOIN public.products pr ON pr.id = pv.product_id
    GROUP BY c.user_id HAVING max(c.updated_at) < now() - interval '1 hour'
  )
  SELECT jsonb_build_object(
    'sales_today', w.sales_today, 'sales_7', w.sales_7, 'sales_30', w.sales_30,
    'orders_today', w.orders_today, 'orders_7', w.orders_7, 'orders_30', w.orders_30,
    'aov_30', CASE WHEN w.orders_30 > 0 THEN round(w.sales_30::numeric / w.orders_30) ELSE 0 END,
    'to_ship', (SELECT count(*) FROM public.orders WHERE status IN ('paid', 'needs_attention') AND fulfillment_status = 'unfulfilled'),
    'needs_attention', (SELECT count(*) FROM public.orders WHERE status = 'needs_attention'),
    'abandoned_carts', (SELECT count(*) FROM carts),
    'abandoned_value', COALESCE((SELECT sum(value) FROM carts), 0),
    'visits_today', COALESCE((SELECT n FROM visits WHERE day = today), 0),
    'visits_7', COALESCE((SELECT sum(n) FROM visits WHERE day > today - 7), 0),
    'visits_30', COALESCE((SELECT sum(n) FROM visits WHERE day > today - 30), 0),
    'visitors_30', (SELECT count(DISTINCT visitor_id) FROM public.site_visits WHERE created_at >= (today - 29)::timestamp AT TIME ZONE tz),
    'top_products', COALESCE((SELECT t FROM top), '[]'),
    'series', (SELECT s FROM series)
  ) INTO result FROM windows w;
  RETURN result;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_dashboard() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_dashboard() TO authenticated;

-- Clienti: admin_overview con totale speso, numero ordini e ultimo ordine.
DROP FUNCTION IF EXISTS public.admin_overview();
CREATE FUNCTION public.admin_overview()
RETURNS TABLE(user_id uuid, email text, signup_at timestamptz, last_sign_in_at timestamptz, nickname text,
  first_name text, last_name text, phone text, city text, address_line text, postal_code text,
  best_score integer, votes_count integer, login_count integer, visit_count integer,
  last_visit_at timestamptz, discount_won_at timestamptz, discount_used_at timestamptz, cart jsonb,
  orders_count integer, total_spent_cents integer, last_order_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
  SELECT u.id, u.email::text, u.created_at, u.last_sign_in_at, p.nickname,
    p.first_name, p.last_name, p.phone, p.city, p.address_line, p.postal_code,
    (SELECT max(l.score) FROM public.leaderboard l WHERE l.user_id = u.id)::int,
    (SELECT count(*) FROM public.idea_votes v WHERE v.user_id = u.id)::int,
    (SELECT count(*) FROM public.login_events e WHERE e.user_id = u.id)::int,
    (SELECT count(*) FROM public.site_visits s WHERE s.user_id = u.id)::int,
    (SELECT max(s.created_at) FROM public.site_visits s WHERE s.user_id = u.id),
    d.won_at, d.used_at,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('title', pr.title, 'size', pv.size, 'quantity', c.quantity, 'updated_at', c.updated_at, 'price_cents', pr.price_cents))
      FROM public.cart_items c JOIN public.product_variants pv ON pv.id = c.variant_id JOIN public.products pr ON pr.id = pv.product_id
      WHERE c.user_id = u.id), '[]'::jsonb),
    (SELECT count(*) FROM public.orders o WHERE o.user_id = u.id AND o.paid_at IS NOT NULL)::int,
    (SELECT COALESCE(sum(public._order_net_cents(o)), 0) FROM public.orders o WHERE o.user_id = u.id)::int,
    (SELECT max(o.paid_at) FROM public.orders o WHERE o.user_id = u.id AND o.paid_at IS NOT NULL)
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.user_id = u.id
  LEFT JOIN public.discounts d ON d.user_id = u.id
  ORDER BY u.created_at DESC;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_overview() TO authenticated;

-- Spedizione: la segna solo un admin sbloccato, e solo su ordini pagati.
CREATE OR REPLACE FUNCTION public.admin_set_fulfillment(p_order_id uuid, p_shipped boolean, p_carrier text DEFAULT NULL, p_tracking text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
  UPDATE public.orders SET
    fulfillment_status = CASE WHEN p_shipped THEN 'shipped' ELSE 'unfulfilled' END,
    shipped_at = CASE WHEN p_shipped THEN COALESCE(shipped_at, now()) ELSE NULL END,
    carrier = NULLIF(trim(p_carrier), ''),
    tracking_number = NULLIF(trim(p_tracking), '')
  WHERE id = p_order_id AND paid_at IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'ordine non pagato o inesistente' USING ERRCODE = '22023'; END IF;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_set_fulfillment(uuid, boolean, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_set_fulfillment(uuid, boolean, text, text) TO authenticated;

-- L'admin può modificare direttamente solo nota interna e campi di spedizione; lo stato pagamento resta al webhook.
REVOKE UPDATE ON public.orders FROM authenticated;
GRANT UPDATE (admin_note, carrier, tracking_number) ON public.orders TO authenticated;
