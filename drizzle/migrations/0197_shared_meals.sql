CREATE TABLE public.shared_meals (
  code text PRIMARY KEY CHECK (code ~ '^[A-Za-z0-9]{8}$'),
  meal_id uuid NOT NULL UNIQUE REFERENCES public.meals(id) ON DELETE CASCADE,
  owner_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.shared_meals TO service_role;
ALTER TABLE public.shared_meals ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.shared_meals IS 'Share links for single meals (/meal/<code>), one per meal. No policies on purpose: read by exact code and written only by server functions with the service role, after checking the meal is the caller''s own.';