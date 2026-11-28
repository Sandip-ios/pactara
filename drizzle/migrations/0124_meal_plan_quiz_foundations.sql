CREATE TABLE public.app_flags (
  key text PRIMARY KEY,
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.app_flags TO authenticated;
GRANT ALL ON public.app_flags TO service_role;
ALTER TABLE public.app_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in members read flags" ON public.app_flags FOR SELECT TO authenticated USING (true);
INSERT INTO public.app_flags (key, enabled) VALUES ('meal_plans_enabled', false) ON CONFLICT (key) DO NOTHING;

CREATE TABLE public.plan_answers (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  workout_goal text,
  experience text,
  equipment text[],
  days smallint,
  meal_goal text,
  diet text,
  allergies text[],
  restrictions text[],
  dislikes text[],
  meal_rhythm text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT plan_answers_workout_goal CHECK (workout_goal IS NULL OR workout_goal IN ('muscle','fat_loss','glutes','strength','beginner','run','mobility')),
  CONSTRAINT plan_answers_experience CHECK (experience IS NULL OR experience IN ('new','some','regular')),
  CONSTRAINT plan_answers_equipment CHECK (equipment IS NULL OR equipment <@ ARRAY['none','dumbbells','band','kettlebell','gym','shoes']),
  CONSTRAINT plan_answers_days CHECK (days IS NULL OR days IN (3,4,5)),
  CONSTRAINT plan_answers_meal_goal CHECK (meal_goal IS NULL OR meal_goal IN ('lose-fat','build-muscle','eat-healthier','fuel-training')),
  CONSTRAINT plan_answers_diet CHECK (diet IS NULL OR diet IN ('classic','flexitarian','low-carb','keto','paleo','pescatarian','vegetarian','vegan')),
  CONSTRAINT plan_answers_allergies CHECK (allergies IS NULL OR allergies <@ ARRAY['Shellfish','Fish','Gluten','Dairy','Tree nuts','Peanuts','Soy','Eggs','Sesame','Mustard']),
  CONSTRAINT plan_answers_restrictions CHECK (restrictions IS NULL OR restrictions <@ ARRAY['Halal','Kosher','No pork','No alcohol']),
  CONSTRAINT plan_answers_dislikes CHECK (dislikes IS NULL OR cardinality(dislikes) <= 60),
  CONSTRAINT plan_answers_rhythm CHECK (meal_rhythm IS NULL OR meal_rhythm IN ('3-meals','3-meals-snacks','2-meals','16-8'))
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.plan_answers TO authenticated;
GRANT ALL ON public.plan_answers TO service_role;
ALTER TABLE public.plan_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own plan answers" ON public.plan_answers FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owner inserts own plan answers" ON public.plan_answers FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner updates own plan answers" ON public.plan_answers FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner deletes own plan answers" ON public.plan_answers FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Under-18 rule enforced at every write, whichever path writes the row.
CREATE OR REPLACE FUNCTION public.plan_answers_teen_guard()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE teen boolean;
BEGIN
  SELECT COALESCE(birthday > (current_date - interval '18 years')::date, false) INTO teen FROM public.profiles WHERE id = NEW.user_id;
  IF COALESCE(teen, false) THEN
    IF NEW.meal_goal IS NOT NULL AND NEW.meal_goal NOT IN ('eat-healthier','fuel-training') THEN
      RAISE EXCEPTION 'meal goal not available' USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.diet = 'keto' THEN RAISE EXCEPTION 'diet not available' USING ERRCODE = 'check_violation'; END IF;
    IF NEW.meal_rhythm = '16-8' THEN RAISE EXCEPTION 'meal rhythm not available' USING ERRCODE = 'check_violation'; END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER plan_answers_teen_guard BEFORE INSERT OR UPDATE ON public.plan_answers
FOR EACH ROW EXECUTE FUNCTION public.plan_answers_teen_guard();

CREATE OR REPLACE FUNCTION public.get_my_plan_answers()
RETURNS SETOF public.plan_answers
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT * FROM public.plan_answers WHERE user_id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.get_my_plan_answers() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_plan_answers() TO authenticated;

CREATE TABLE public.meal_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  summary text,
  cover_url text,
  weeks smallint NOT NULL,
  days_per_week smallint NOT NULL DEFAULT 7,
  goals text[] NOT NULL DEFAULT '{}',
  diets text[] NOT NULL DEFAULT '{}',
  free_from text[] NOT NULL DEFAULT '{}',
  ingredients text[] NOT NULL DEFAULT '{}',
  rhythms text[] NOT NULL DEFAULT '{}',
  tags text[] NOT NULL DEFAULT '{}',
  published boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON COLUMN public.meal_plans.free_from IS 'Allergy and restriction labels this plan is free of / compatible with (e.g. Peanuts, Halal).';
GRANT SELECT ON public.meal_plans TO authenticated;
GRANT ALL ON public.meal_plans TO service_role;
ALTER TABLE public.meal_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Signed-in members read published meal plans" ON public.meal_plans FOR SELECT TO authenticated USING (published);