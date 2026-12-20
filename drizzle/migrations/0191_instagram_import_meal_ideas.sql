ALTER TABLE public.meals ADD COLUMN source_idea integer CHECK (source_idea IS NULL OR source_idea BETWEEN 1 AND 30);
COMMENT ON COLUMN public.meals.source_idea IS 'Place of this meal inside the Instagram reel it was imported from, when the reel is a set of separate meal ideas; null for a reel that is one meal.';
CREATE UNIQUE INDEX meals_user_source_url_idea_uidx ON public.meals (user_id, source_url, COALESCE(source_idea, 0)) WHERE source_url IS NOT NULL;
DROP INDEX public.meals_user_source_url_uidx;