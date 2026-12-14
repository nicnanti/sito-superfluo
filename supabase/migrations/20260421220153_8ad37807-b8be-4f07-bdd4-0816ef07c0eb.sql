-- 1. Enum ruoli
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

-- 2. Tabella user_roles (separata dai profili per sicurezza)
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- 3. Funzione has_role (security definer per evitare ricorsione RLS)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- 4. Policy su user_roles: solo admin possono leggere/scrivere
CREATE POLICY "Admins read roles"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins insert roles"
  ON public.user_roles FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins delete roles"
  ON public.user_roles FOR DELETE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- 5. Funzione admin_get_users: ritorna utenti + email + aggregati. Solo admin.
CREATE OR REPLACE FUNCTION public.admin_get_users()
RETURNS TABLE (
  user_id uuid,
  email text,
  signup_at timestamptz,
  nickname text,
  bio text,
  age integer,
  city text,
  gender text,
  looking_for text,
  interests text[],
  avatar_url text,
  photos text[],
  profile_complete boolean,
  best_score integer,
  votes_count integer,
  votes jsonb
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  RETURN QUERY
  SELECT
    u.id AS user_id,
    u.email::text AS email,
    u.created_at AS signup_at,
    p.nickname,
    p.bio,
    p.age,
    p.city,
    p.gender,
    p.looking_for,
    p.interests,
    p.avatar_url,
    p.photos,
    COALESCE(p.profile_complete, false) AS profile_complete,
    (SELECT MAX(l.score) FROM public.leaderboard l WHERE l.user_id = u.id) AS best_score,
    (SELECT COUNT(*)::int FROM public.idea_votes v WHERE v.user_id = u.id) AS votes_count,
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'idea_id', v.idea_id,
            'idea_text', i.idea_text,
            'rank', i.rank,
            'vote', v.vote,
            'created_at', v.created_at
          ) ORDER BY i.rank
        )
        FROM public.idea_votes v
        JOIN public.idee_di_merda i ON i.id = v.idea_id
        WHERE v.user_id = u.id
      ),
      '[]'::jsonb
    ) AS votes
  FROM auth.users u
  LEFT JOIN public.profiles p ON p.user_id = u.id
  ORDER BY u.created_at DESC;
END;
$$;

-- 6. Assegno admin agli account esistenti
INSERT INTO public.user_roles (user_id, role)
SELECT id, 'admin'::public.app_role
FROM auth.users
WHERE email IN ('superfluo.clothing@gmail.com', 'nicola.nanti05@gmail.com')
ON CONFLICT (user_id, role) DO NOTHING;