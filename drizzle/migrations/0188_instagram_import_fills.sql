CREATE TABLE public.instagram_import_fills (
  shortcode text NOT NULL REFERENCES public.instagram_imports(shortcode) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (shortcode, user_id)
);
CREATE INDEX instagram_import_fills_user_idx ON public.instagram_import_fills (user_id);
GRANT ALL ON public.instagram_import_fills TO service_role;
ALTER TABLE public.instagram_import_fills ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.instagram_import_fills IS 'A member''s screenshot-completed version of an imported reel. No policies on purpose: service role only.';