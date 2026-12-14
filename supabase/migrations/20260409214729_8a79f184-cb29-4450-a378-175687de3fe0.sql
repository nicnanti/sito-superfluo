
CREATE TABLE public.idee_di_merda (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  rank INTEGER NOT NULL,
  idea_text TEXT NOT NULL,
  author TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.idee_di_merda ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view ideas" ON public.idee_di_merda FOR SELECT USING (true);
CREATE POLICY "Anyone can insert ideas" ON public.idee_di_merda FOR INSERT WITH CHECK (true);
CREATE POLICY "Anyone can update ideas" ON public.idee_di_merda FOR UPDATE USING (true) WITH CHECK (true);
CREATE POLICY "Anyone can delete ideas" ON public.idee_di_merda FOR DELETE USING (true);
