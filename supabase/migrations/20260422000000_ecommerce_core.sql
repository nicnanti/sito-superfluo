
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name text,
  ADD COLUMN IF NOT EXISTS last_name text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS address_line text,
  ADD COLUMN IF NOT EXISTS postal_code text,
  ADD COLUMN IF NOT EXISTS province text,
  ADD COLUMN IF NOT EXISTS country text DEFAULT 'IT';

-- admin unlock (password gate, written only by edge function)
CREATE TABLE public.admin_unlocks (
  user_id uuid PRIMARY KEY,
  expires_at timestamptz NOT NULL
);
GRANT ALL ON public.admin_unlocks TO service_role;
GRANT SELECT ON public.admin_unlocks TO authenticated;
ALTER TABLE public.admin_unlocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own unlock readable" ON public.admin_unlocks FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.is_admin_unlocked()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin') AND EXISTS (
    SELECT 1 FROM public.admin_unlocks WHERE user_id = auth.uid() AND expires_at > now());
$$;

CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  handle text NOT NULL UNIQUE,
  title text NOT NULL,
  description text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  price_cents integer NOT NULL DEFAULT 0,
  compare_at_cents integer,
  color text,
  material text,
  fit text,
  weight_grams integer,
  size_guide text,
  care text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  url text NOT NULL,
  alt text,
  position integer NOT NULL DEFAULT 0
);
CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  size text NOT NULL,
  sku text,
  stock integer NOT NULL DEFAULT 0,
  position integer NOT NULL DEFAULT 0
);
GRANT SELECT ON public.products, public.product_images, public.product_variants TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products, public.product_images, public.product_variants TO authenticated;
GRANT ALL ON public.products, public.product_images, public.product_variants TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Active products public" ON public.products FOR SELECT USING (status = 'active' OR public.is_admin_unlocked());
CREATE POLICY "Admin manage products" ON public.products FOR ALL TO authenticated USING (public.is_admin_unlocked()) WITH CHECK (public.is_admin_unlocked());
CREATE POLICY "Images public" ON public.product_images FOR SELECT USING (true);
CREATE POLICY "Admin manage images" ON public.product_images FOR ALL TO authenticated USING (public.is_admin_unlocked()) WITH CHECK (public.is_admin_unlocked());
CREATE POLICY "Variants public" ON public.product_variants FOR SELECT USING (true);
CREATE POLICY "Admin manage variants" ON public.product_variants FOR ALL TO authenticated USING (public.is_admin_unlocked()) WITH CHECK (public.is_admin_unlocked());
CREATE TRIGGER products_updated BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE public.cart_items (
  user_id uuid NOT NULL,
  variant_id uuid NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, variant_id)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cart_items TO authenticated;
GRANT ALL ON public.cart_items TO service_role;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own cart" ON public.cart_items FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin read carts" ON public.cart_items FOR SELECT TO authenticated USING (public.is_admin_unlocked());

CREATE TABLE public.discounts (
  user_id uuid PRIMARY KEY,
  percent integer NOT NULL DEFAULT 10,
  won_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz,
  order_id uuid
);
GRANT SELECT ON public.discounts TO authenticated;
GRANT ALL ON public.discounts TO service_role;
ALTER TABLE public.discounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own discount" ON public.discounts FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin_unlocked());

CREATE OR REPLACE FUNCTION public.claim_camicazze_discount()
RETURNS public.discounts LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.discounts;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  INSERT INTO public.discounts(user_id) VALUES (auth.uid()) ON CONFLICT (user_id) DO NOTHING;
  SELECT * INTO r FROM public.discounts WHERE user_id = auth.uid();
  RETURN r;
END $$;
REVOKE EXECUTE ON FUNCTION public.claim_camicazze_discount() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.claim_camicazze_discount() TO authenticated;

CREATE TABLE public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  email text NOT NULL,
  first_name text NOT NULL,
  last_name text NOT NULL,
  phone text,
  address_line text NOT NULL,
  city text NOT NULL,
  postal_code text NOT NULL,
  province text,
  country text NOT NULL DEFAULT 'IT',
  notes text,
  subtotal_cents integer NOT NULL,
  discount_cents integer NOT NULL DEFAULT 0,
  shipping_cents integer NOT NULL DEFAULT 0,
  total_cents integer NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  stripe_session_id text,
  environment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz
);
CREATE TABLE public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  variant_id uuid,
  title text NOT NULL,
  size text NOT NULL,
  quantity integer NOT NULL,
  unit_cents integer NOT NULL
);
GRANT SELECT ON public.orders, public.order_items TO authenticated;
GRANT ALL ON public.orders, public.order_items TO service_role;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own or admin orders" ON public.orders FOR SELECT TO authenticated USING (auth.uid() = user_id OR public.is_admin_unlocked());
CREATE POLICY "Own or admin order items" ON public.order_items FOR SELECT TO authenticated USING (
  public.is_admin_unlocked() OR EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_id AND o.user_id = auth.uid()));
CREATE POLICY "Admin update orders" ON public.orders FOR UPDATE TO authenticated USING (public.is_admin_unlocked()) WITH CHECK (public.is_admin_unlocked());
GRANT UPDATE ON public.orders TO authenticated;

CREATE TABLE public.site_visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  visitor_id text NOT NULL,
  path text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.site_visits TO anon, authenticated;
GRANT SELECT ON public.site_visits TO authenticated;
GRANT ALL ON public.site_visits TO service_role;
ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Log visits" ON public.site_visits FOR INSERT WITH CHECK ((user_id IS NULL OR user_id = auth.uid()) AND length(path) < 300 AND length(visitor_id) < 80);
CREATE POLICY "Admin read visits" ON public.site_visits FOR SELECT TO authenticated USING (public.is_admin_unlocked());

CREATE TABLE public.login_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT, SELECT ON public.login_events TO authenticated;
GRANT ALL ON public.login_events TO service_role;
ALTER TABLE public.login_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Log own login" ON public.login_events FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Admin read logins" ON public.login_events FOR SELECT TO authenticated USING (public.is_admin_unlocked());

CREATE OR REPLACE FUNCTION public.admin_overview()
RETURNS TABLE(user_id uuid, email text, signup_at timestamptz, last_sign_in_at timestamptz, nickname text,
  first_name text, last_name text, phone text, city text, address_line text, postal_code text,
  profile_complete boolean, best_score integer, votes_count integer, login_count integer, visit_count integer,
  last_visit_at timestamptz, discount_won_at timestamptz, discount_used_at timestamptz, cart jsonb, orders_count integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden'; END IF;
  RETURN QUERY
  SELECT u.id, u.email::text, u.created_at, u.last_sign_in_at, p.nickname,
    p.first_name, p.last_name, p.phone, p.city, p.address_line, p.postal_code,
    COALESCE(p.profile_complete,false),
    (SELECT max(l.score) FROM public.leaderboard l WHERE l.user_id = u.id)::int,
    (SELECT count(*) FROM public.idea_votes v WHERE v.user_id = u.id)::int,
    (SELECT count(*) FROM public.login_events e WHERE e.user_id = u.id)::int,
    (SELECT count(*) FROM public.site_visits s WHERE s.user_id = u.id)::int,
    (SELECT max(s.created_at) FROM public.site_visits s WHERE s.user_id = u.id),
    d.won_at, d.used_at,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('title', pr.title, 'size', pv.size, 'quantity', c.quantity, 'updated_at', c.updated_at, 'price_cents', pr.price_cents))
      FROM public.cart_items c JOIN public.product_variants pv ON pv.id = c.variant_id JOIN public.products pr ON pr.id = pv.product_id
      WHERE c.user_id = u.id), '[]'::jsonb),
    (SELECT count(*) FROM public.orders o WHERE o.user_id = u.id AND o.status = 'paid')::int
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.user_id = u.id
  LEFT JOIN public.discounts d ON d.user_id = u.id
  ORDER BY u.created_at DESC;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_overview() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.admin_overview() TO authenticated;
