-- =====================================================================
-- Pagamenti Stripe propri: impostazioni negozio, ordini, magazzino,
-- fulfillment transazionale e idempotente.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. SETTINGS (una sola riga): spedizione, soglie, sconto camicazze
-- ---------------------------------------------------------------------
CREATE TABLE public.settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  shipping_flat_cents integer NOT NULL DEFAULT 500 CHECK (shipping_flat_cents >= 0),
  free_shipping_threshold_cents integer DEFAULT 10000 CHECK (free_shipping_threshold_cents IS NULL OR free_shipping_threshold_cents >= 0),
  low_stock_threshold integer NOT NULL DEFAULT 3 CHECK (low_stock_threshold >= 0),
  camicazze_discount_percent integer NOT NULL DEFAULT 10 CHECK (camicazze_discount_percent BETWEEN 0 AND 90),
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.settings (id) VALUES (1);
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Settings readable by all" ON public.settings FOR SELECT USING (true);
CREATE POLICY "Admin update settings" ON public.settings FOR UPDATE TO authenticated
  USING (public.is_admin_unlocked()) WITH CHECK (public.is_admin_unlocked());
REVOKE ALL ON public.settings FROM anon, authenticated;
GRANT SELECT ON public.settings TO anon, authenticated;
GRANT UPDATE ON public.settings TO authenticated;
GRANT ALL ON public.settings TO service_role;
CREATE TRIGGER settings_updated BEFORE UPDATE ON public.settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Lo sconto vinto prende la percentuale corrente dalle impostazioni.
ALTER TABLE public.discounts ALTER COLUMN percent DROP DEFAULT;
CREATE OR REPLACE FUNCTION public.claim_camicazze_discount()
RETURNS public.discounts LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.discounts;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  INSERT INTO public.discounts(user_id, percent)
  VALUES (auth.uid(), (SELECT camicazze_discount_percent FROM public.settings WHERE id = 1))
  ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO r FROM public.discounts WHERE user_id = auth.uid();
  RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.claim_camicazze_discount() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_camicazze_discount() TO authenticated;

-- ---------------------------------------------------------------------
-- 2. ORDERS: via environment (sandbox/live), dati di pagamento reali
-- ---------------------------------------------------------------------
ALTER TABLE public.orders DROP COLUMN IF EXISTS environment;

CREATE SEQUENCE public.order_number_seq START WITH 1001;
GRANT USAGE ON SEQUENCE public.order_number_seq TO service_role;

ALTER TABLE public.orders
  ADD COLUMN order_number bigint NOT NULL DEFAULT nextval('public.order_number_seq') UNIQUE,
  ADD COLUMN livemode boolean,
  ADD COLUMN stripe_payment_intent text,
  ADD COLUMN amount_paid_cents integer,
  ADD COLUMN refunded_cents integer NOT NULL DEFAULT 0,
  ADD COLUMN restocked_at timestamptz,
  ADD COLUMN attention_reason text,
  ADD COLUMN fulfillment_status text NOT NULL DEFAULT 'unfulfilled' CHECK (fulfillment_status IN ('unfulfilled', 'shipped')),
  ADD COLUMN shipped_at timestamptz,
  ADD COLUMN carrier text,
  ADD COLUMN tracking_number text,
  ADD COLUMN admin_note text,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
ALTER SEQUENCE public.order_number_seq OWNED BY public.orders.order_number;

ALTER TABLE public.orders ADD CONSTRAINT orders_status_check CHECK (status IN
  ('pending', 'paid', 'needs_attention', 'expired', 'failed', 'canceled', 'refunded', 'partially_refunded'));
CREATE UNIQUE INDEX orders_stripe_session_idx ON public.orders (stripe_session_id) WHERE stripe_session_id IS NOT NULL;
CREATE INDEX orders_payment_intent_idx ON public.orders (stripe_payment_intent) WHERE stripe_payment_intent IS NOT NULL;
CREATE INDEX orders_user_idx ON public.orders (user_id, created_at DESC);
CREATE TRIGGER orders_updated BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.order_items ADD COLUMN product_id uuid;
CREATE INDEX order_items_order_idx ON public.order_items (order_id);

-- ---------------------------------------------------------------------
-- 3. Customer Stripe riutilizzato per utente (uno per modalità test/live)
-- ---------------------------------------------------------------------
CREATE TABLE public.stripe_customers (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  livemode boolean NOT NULL,
  customer_id text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, livemode)
);
ALTER TABLE public.stripe_customers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stripe_customers FROM anon, authenticated;
GRANT ALL ON public.stripe_customers TO service_role;

-- Eventi webhook già elaborati (Stripe può reinviarli).
CREATE TABLE public.stripe_events (
  event_id text PRIMARY KEY,
  type text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.stripe_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stripe_events FROM anon, authenticated;
GRANT ALL ON public.stripe_events TO service_role;

-- ---------------------------------------------------------------------
-- 4. INVENTORY MOVEMENTS: storico di ogni variazione di stock
-- ---------------------------------------------------------------------
CREATE TABLE public.inventory_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id uuid REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_title text,
  size text,
  quantity_change integer NOT NULL,
  stock_after integer,
  reason text NOT NULL CHECK (reason IN ('sale', 'refund', 'manual')),
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_movements_variant_idx ON public.inventory_movements (variant_id, created_at DESC);
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin read movements" ON public.inventory_movements FOR SELECT TO authenticated USING (public.is_admin_unlocked());
REVOKE ALL ON public.inventory_movements FROM anon, authenticated;
GRANT SELECT ON public.inventory_movements TO authenticated;
GRANT ALL ON public.inventory_movements TO service_role;

-- ---------------------------------------------------------------------
-- 5. fulfill_order: pagato → stock, sconto, carrello, movimenti.
--    Una transazione, idempotente (un ordine già evaso non viene toccato).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.fulfill_order(
  p_order_id uuid,
  p_payment_intent text DEFAULT NULL,
  p_amount_paid_cents integer DEFAULT NULL,
  p_email text DEFAULT NULL,
  p_livemode boolean DEFAULT NULL
) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o public.orders;
  it record;
  new_stock integer;
  missing text[] := '{}';
  final_status text;
BEGIN
  SELECT * INTO o FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ordine % non trovato', p_order_id; END IF;
  -- Idempotenza: già evaso (o rimborsato dopo l'evasione).
  IF o.paid_at IS NOT NULL THEN RETURN o.status; END IF;

  FOR it IN SELECT * FROM public.order_items WHERE order_id = o.id ORDER BY id LOOP
    IF it.variant_id IS NULL THEN
      missing := missing || (it.title || ' ' || it.size);
      CONTINUE;
    END IF;
    UPDATE public.product_variants SET stock = stock - it.quantity
      WHERE id = it.variant_id AND stock - it.quantity >= 0
      RETURNING stock INTO new_stock;
    IF FOUND THEN
      INSERT INTO public.inventory_movements (variant_id, product_title, size, quantity_change, stock_after, reason, order_id)
      VALUES (it.variant_id, it.title, it.size, -it.quantity, new_stock, 'sale', o.id);
    ELSE
      missing := missing || (it.title || ' ' || it.size);
    END IF;
  END LOOP;

  final_status := CASE WHEN cardinality(missing) > 0 THEN 'needs_attention' ELSE 'paid' END;

  UPDATE public.orders SET
    status = final_status,
    paid_at = now(),
    stripe_payment_intent = COALESCE(p_payment_intent, stripe_payment_intent),
    amount_paid_cents = COALESCE(p_amount_paid_cents, amount_paid_cents),
    email = COALESCE(NULLIF(p_email, ''), email),
    livemode = COALESCE(p_livemode, livemode),
    attention_reason = CASE WHEN cardinality(missing) > 0
      THEN 'stock insufficiente: ' || array_to_string(missing, ', ') ELSE NULL END
  WHERE id = o.id;

  IF o.discount_cents > 0 THEN
    UPDATE public.discounts SET used_at = now(), order_id = o.id
      WHERE user_id = o.user_id AND used_at IS NULL;
  END IF;

  DELETE FROM public.cart_items WHERE user_id = o.user_id;
  RETURN final_status;
END $$;
REVOKE EXECUTE ON FUNCTION public.fulfill_order(uuid, text, integer, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fulfill_order(uuid, text, integer, text, boolean) TO service_role;

-- Rimborso registrato (valore assoluto da Stripe: idempotente).
CREATE OR REPLACE FUNCTION public.apply_refund(p_order_id uuid, p_refunded_cents integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.orders;
BEGIN
  SELECT * INTO o FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ordine % non trovato', p_order_id; END IF;
  IF p_refunded_cents <= 0 THEN RETURN o.status; END IF;
  UPDATE public.orders SET
    refunded_cents = GREATEST(refunded_cents, p_refunded_cents),
    status = CASE WHEN GREATEST(refunded_cents, p_refunded_cents) >= COALESCE(amount_paid_cents, total_cents)
                  THEN 'refunded' ELSE 'partially_refunded' END
  WHERE id = o.id
  RETURNING status INTO o.status;
  RETURN o.status;
END $$;
REVOKE EXECUTE ON FUNCTION public.apply_refund(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_refund(uuid, integer) TO service_role;

-- Rimette in magazzino gli articoli di un ordine (una volta sola).
CREATE OR REPLACE FUNCTION public.restock_order(p_order_id uuid, p_admin uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.orders; it record; new_stock integer; n integer := 0;
BEGIN
  SELECT * INTO o FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ordine % non trovato', p_order_id; END IF;
  IF o.restocked_at IS NOT NULL OR o.paid_at IS NULL THEN RETURN 0; END IF;
  FOR it IN
    SELECT oi.* FROM public.order_items oi
    WHERE oi.order_id = o.id AND oi.variant_id IS NOT NULL
      -- solo gli articoli per cui lo stock era stato davvero scalato
      AND EXISTS (SELECT 1 FROM public.inventory_movements m WHERE m.order_id = o.id AND m.variant_id = oi.variant_id AND m.reason = 'sale')
  LOOP
    UPDATE public.product_variants SET stock = stock + it.quantity WHERE id = it.variant_id RETURNING stock INTO new_stock;
    IF FOUND THEN
      INSERT INTO public.inventory_movements (variant_id, product_title, size, quantity_change, stock_after, reason, order_id, created_by)
      VALUES (it.variant_id, it.title, it.size, it.quantity, new_stock, 'refund', o.id, p_admin);
      n := n + it.quantity;
    END IF;
  END LOOP;
  UPDATE public.orders SET restocked_at = now() WHERE id = o.id;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.restock_order(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restock_order(uuid, uuid) TO service_role;

-- L'admin può verificare dal server di essere sbloccato (usato da admin-refund).
GRANT EXECUTE ON FUNCTION public.is_admin_unlocked() TO authenticated;

-- ---------------------------------------------------------------------
-- 6. Garanzia RLS su ogni tabella public
-- ---------------------------------------------------------------------
DO $$
DECLARE r record;
BEGIN
  FOR r IN
    SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
  LOOP
    RAISE EXCEPTION 'RLS disattivata su public.%', r.relname;
  END LOOP;
END $$;
