
ALTER TABLE public.leaderboard DROP CONSTRAINT IF EXISTS leaderboard_player_name_email_unique;
ALTER TABLE public.leaderboard DROP CONSTRAINT IF EXISTS leaderboard_player_name_unique;

ALTER TABLE public.leaderboard ADD CONSTRAINT leaderboard_player_name_unique UNIQUE (player_name);
ALTER TABLE public.leaderboard ADD CONSTRAINT leaderboard_email_unique UNIQUE (email);
