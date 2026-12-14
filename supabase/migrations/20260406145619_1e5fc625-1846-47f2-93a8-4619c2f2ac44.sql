
ALTER TABLE public.leaderboard ADD COLUMN email TEXT;

ALTER TABLE public.leaderboard DROP CONSTRAINT leaderboard_player_name_unique;

ALTER TABLE public.leaderboard ADD CONSTRAINT leaderboard_player_name_email_unique UNIQUE (player_name, email);
