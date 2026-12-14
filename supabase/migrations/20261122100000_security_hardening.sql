-- =====================================================================
-- Sicurezza: nessun dato personale di un cliente leggibile da altri,
-- nessuna scrittura anonima, RLS su ogni tabella di public.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. PROFILES: via i campi Smash, lettura solo propria o da admin sbloccato
-- ---------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.admin_get_users();  -- usava i campi Smash e controllava solo il ruolo

ALTER TABLE public.profiles
  DROP COLUMN IF EXISTS bio,
  DROP COLUMN IF EXISTS age,
  DROP COLUMN IF EXISTS gender,
  DROP COLUMN IF EXISTS looking_for,
  DROP COLUMN IF EXISTS interests,
  DROP COLUMN IF EXISTS photos,
  DROP COLUMN IF EXISTS profile_complete;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_nickname_length CHECK (char_length(nickname) BETWEEN 1 AND 40);

DROP POLICY IF EXISTS "Profiles readable by all" ON public.profiles;
DROP POLICY IF EXISTS "Users delete own profile" ON public.profiles;  -- si cancella con delete_my_account()

CREATE POLICY "Own profile or admin readable"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin_unlocked());

REVOKE ALL ON public.profiles FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;

-- Nome pubblico: solo campi non sensibili. Vista security definer (proprietario postgres)
-- così bypassa l'RLS di profiles ma espone esclusivamente queste tre colonne.
CREATE VIEW public.public_profiles WITH (security_invoker = false) AS
  SELECT user_id, nickname, avatar_url FROM public.profiles;
REVOKE ALL ON public.public_profiles FROM anon, authenticated;
GRANT SELECT ON public.public_profiles TO anon, authenticated;

-- Nickname iniziale: niente più profile_complete, lunghezza limitata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  base_nick text;
  final_nick text;
  i int := 0;
BEGIN
  base_nick := left(nullif(trim(COALESCE(NEW.raw_user_meta_data->>'nickname', split_part(NEW.email, '@', 1))), ''), 30);
  base_nick := COALESCE(base_nick, 'utente');
  final_nick := base_nick;
  WHILE EXISTS (SELECT 1 FROM public.profiles WHERE nickname = final_nick) LOOP
    i := i + 1;
    final_nick := base_nick || i::text;
  END LOOP;
  INSERT INTO public.profiles (user_id, nickname) VALUES (NEW.id, final_nick);
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------
-- 2. LEADERBOARD: scrittura solo sulla propria riga, cancellazione solo admin
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Users delete own score" ON public.leaderboard;
CREATE POLICY "Admin delete scores"
  ON public.leaderboard FOR DELETE TO authenticated
  USING (public.is_admin_unlocked());

ALTER TABLE public.leaderboard
  ADD CONSTRAINT leaderboard_score_range CHECK (score BETWEEN 0 AND 10000000),
  ADD CONSTRAINT leaderboard_player_name_length CHECK (char_length(player_name) BETWEEN 1 AND 40);

REVOKE ALL ON public.leaderboard FROM anon, authenticated;
GRANT SELECT ON public.leaderboard TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.leaderboard TO authenticated;
GRANT ALL ON public.leaderboard TO service_role;

-- La tabella è stata ricreata dopo essere stata aggiunta al realtime: la rimetto.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'leaderboard') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.leaderboard;
  END IF;
END $$;

-- ---------------------------------------------------------------------
-- 3. IDEE DI MERDA: lettura pubblica, scrittura solo admin sbloccato
--    (non ha user_id: le idee le inserisce solo l'admin)
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Anyone can insert ideas" ON public.idee_di_merda;
DROP POLICY IF EXISTS "Anyone can update ideas" ON public.idee_di_merda;
DROP POLICY IF EXISTS "Anyone can delete ideas" ON public.idee_di_merda;
CREATE POLICY "Admin manage ideas"
  ON public.idee_di_merda FOR ALL TO authenticated
  USING (public.is_admin_unlocked()) WITH CHECK (public.is_admin_unlocked());

REVOKE ALL ON public.idee_di_merda FROM anon, authenticated;
GRANT SELECT ON public.idee_di_merda TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.idee_di_merda TO authenticated;
GRANT ALL ON public.idee_di_merda TO service_role;

-- ---------------------------------------------------------------------
-- 4. IDEA VOTES: già limitati alle proprie righe; privilegi espliciti
-- ---------------------------------------------------------------------
REVOKE ALL ON public.idea_votes FROM anon, authenticated;
GRANT SELECT ON public.idea_votes TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.idea_votes TO authenticated;
GRANT ALL ON public.idea_votes TO service_role;

-- ---------------------------------------------------------------------
-- 5. USER ROLES: ognuno legge il proprio ruolo; gestione solo admin sbloccato
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Admins read roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins insert roles" ON public.user_roles;
DROP POLICY IF EXISTS "Admins delete roles" ON public.user_roles;
CREATE POLICY "Own role or admin readable"
  ON public.user_roles FOR SELECT TO authenticated
  USING (auth.uid() = user_id OR public.is_admin_unlocked());
CREATE POLICY "Admin insert roles"
  ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_unlocked());
CREATE POLICY "Admin delete roles"
  ON public.user_roles FOR DELETE TO authenticated
  USING (public.is_admin_unlocked());

REVOKE ALL ON public.user_roles FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;

-- has_role serve solo dentro altre funzioni security definer: non va esposta via API
-- (permetterebbe a chiunque di scoprire quali utenti sono admin).
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon, authenticated;

-- ---------------------------------------------------------------------
-- 6. CATALOGO: immagini e varianti di una bozza non sono pubbliche
-- ---------------------------------------------------------------------
DROP POLICY IF EXISTS "Images public" ON public.product_images;
DROP POLICY IF EXISTS "Variants public" ON public.product_variants;
-- La sottoquery su products rispetta già l'RLS di products (attivi, o admin sbloccato).
CREATE POLICY "Images of visible products"
  ON public.product_images FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id));
CREATE POLICY "Variants of visible products"
  ON public.product_variants FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.products p WHERE p.id = product_id));

REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.products, public.product_images, public.product_variants FROM anon;

-- ---------------------------------------------------------------------
-- 7. CARRELLO: quantità sensate
-- ---------------------------------------------------------------------
ALTER TABLE public.cart_items
  ADD CONSTRAINT cart_items_quantity_range CHECK (quantity BETWEEN 1 AND 99);
REVOKE ALL ON public.cart_items FROM anon;

-- ---------------------------------------------------------------------
-- 8. Tabelle e-commerce senza accesso anonimo
-- ---------------------------------------------------------------------
REVOKE ALL ON public.orders, public.order_items, public.discounts, public.admin_unlocks, public.login_events FROM anon;
REVOKE INSERT, DELETE, TRUNCATE ON public.orders, public.order_items, public.discounts FROM authenticated;

-- ---------------------------------------------------------------------
-- 9. admin_overview senza i campi Smash
-- ---------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.admin_overview();
CREATE FUNCTION public.admin_overview()
RETURNS TABLE(user_id uuid, email text, signup_at timestamptz, last_sign_in_at timestamptz, nickname text,
  first_name text, last_name text, phone text, city text, address_line text, postal_code text,
  best_score integer, votes_count integer, login_count integer, visit_count integer,
  last_visit_at timestamptz, discount_won_at timestamptz, discount_used_at timestamptz, cart jsonb, orders_count integer)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin_unlocked() THEN RAISE EXCEPTION 'forbidden'; END IF;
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
    (SELECT count(*) FROM public.orders o WHERE o.user_id = u.id AND o.status = 'paid')::int
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.user_id = u.id
  LEFT JOIN public.discounts d ON d.user_id = u.id
  ORDER BY u.created_at DESC;
END $$;
REVOKE EXECUTE ON FUNCTION public.admin_overview() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_overview() TO authenticated;

-- ---------------------------------------------------------------------
-- 10. Cancellazione account dell'utente (profilo, punteggi e voti in cascata).
--     Gli ordini restano per obblighi fiscali. Le foto avatar le cancella il client
--     via Storage API prima di chiamare questa funzione.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not authenticated'; END IF;
  DELETE FROM public.cart_items WHERE user_id = uid;
  DELETE FROM public.discounts WHERE user_id = uid AND used_at IS NULL;
  DELETE FROM public.login_events WHERE user_id = uid;
  UPDATE public.site_visits SET user_id = NULL WHERE user_id = uid;
  DELETE FROM public.user_roles WHERE user_id = uid;
  DELETE FROM public.admin_unlocks WHERE user_id = uid;
  DELETE FROM auth.users WHERE id = uid;
END $$;
REVOKE EXECUTE ON FUNCTION public.delete_my_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;

-- ---------------------------------------------------------------------
-- 11. Garanzia: ogni tabella in public ha l'RLS attiva (la migrazione fallisce altrimenti)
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
