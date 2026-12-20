ALTER TABLE public.workouts ADD COLUMN source_day integer CHECK (source_day IS NULL OR source_day BETWEEN 1 AND 30);
COMMENT ON COLUMN public.workouts.source_day IS 'Day number inside the Instagram reel this workout was imported from, when the reel is split into days; null for a one-day reel.';
CREATE UNIQUE INDEX workouts_user_source_url_day_uidx ON public.workouts (user_id, source_url, COALESCE(source_day, 0)) WHERE source_url IS NOT NULL;
DROP INDEX public.workouts_user_source_url_uidx;