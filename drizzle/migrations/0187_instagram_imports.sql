CREATE TABLE public.instagram_imports (
  shortcode text PRIMARY KEY CHECK (shortcode ~ '^[A-Za-z0-9_-]{5,40}$'),
  source_url text NOT NULL,
  creator_username text,
  thumbnail_url text,
  scrape jsonb,
  result jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.instagram_imports TO service_role;
ALTER TABLE public.instagram_imports ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.instagram_imports IS 'Cache of imported Instagram reels by shortcode. No policies on purpose: read and written only by server functions with the service role.';

ALTER TABLE public.workouts ADD COLUMN source_name text CHECK (source_name IS NULL OR char_length(source_name) <= 80);
ALTER TABLE public.workouts ADD COLUMN source_url text CHECK (source_url IS NULL OR char_length(source_url) <= 300);
CREATE UNIQUE INDEX workouts_user_source_url_uidx ON public.workouts (user_id, source_url) WHERE source_url IS NOT NULL;

ALTER TABLE public.meals ADD COLUMN source_url text CHECK (source_url IS NULL OR char_length(source_url) <= 300);
CREATE UNIQUE INDEX meals_user_source_url_uidx ON public.meals (user_id, source_url) WHERE source_url IS NOT NULL;