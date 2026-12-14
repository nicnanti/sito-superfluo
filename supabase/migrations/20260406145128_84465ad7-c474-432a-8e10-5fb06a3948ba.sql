
ALTER TABLE public.leaderboard ADD CONSTRAINT leaderboard_player_name_unique UNIQUE (player_name);

CREATE POLICY "Anyone can update scores" ON public.leaderboard FOR UPDATE USING (true) WITH CHECK (true);
