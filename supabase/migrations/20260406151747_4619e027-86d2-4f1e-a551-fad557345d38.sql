-- Allow deleting leaderboard records
CREATE POLICY "Anyone can delete scores"
ON public.leaderboard
FOR DELETE
TO public
USING (true);

-- Enable realtime for leaderboard
ALTER PUBLICATION supabase_realtime ADD TABLE public.leaderboard;