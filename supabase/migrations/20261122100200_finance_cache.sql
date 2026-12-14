-- Cache condivisa delle quotazioni della colonna finanza (/old-home).
-- La scrive solo la edge function finance-quotes (service role), al massimo una volta ogni 24h.
CREATE TABLE public.finance_cache (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data jsonb NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.finance_cache ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_cache FROM anon, authenticated;
GRANT ALL ON public.finance_cache TO service_role;
