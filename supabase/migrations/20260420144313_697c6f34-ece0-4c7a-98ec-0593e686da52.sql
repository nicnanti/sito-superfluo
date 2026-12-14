-- Drop old foreign key and table for ideas (vuota), point idea_votes to idee_di_merda
ALTER TABLE public.idea_votes DROP CONSTRAINT IF EXISTS idea_votes_idea_id_fkey;
DROP TABLE IF EXISTS public.ideas;

ALTER TABLE public.idea_votes
  ADD CONSTRAINT idea_votes_idea_id_fkey
  FOREIGN KEY (idea_id) REFERENCES public.idee_di_merda(id) ON DELETE CASCADE;