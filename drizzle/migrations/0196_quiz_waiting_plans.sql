CREATE TABLE public.quiz_signups (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  app_opened_at timestamptz,
  setup_done_at timestamptz
);
COMMENT ON TABLE public.quiz_signups IS 'Accounts made on the public quiz. Written only by the server.';
COMMENT ON COLUMN public.quiz_signups.app_opened_at IS 'First time they opened the signed-in app; their 7 free days count from here instead of from the account.';
COMMENT ON COLUMN public.quiz_signups.setup_done_at IS 'When they finished the first steps in the app (username, privacy, photo, crew).';
REVOKE ALL ON TABLE public.quiz_signups FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.quiz_signups TO authenticated;
GRANT ALL ON public.quiz_signups TO service_role;
ALTER TABLE public.quiz_signups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own quiz signup" ON public.quiz_signups FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE TABLE public.quiz_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  quiz_date date NOT NULL,
  seed text NOT NULL,
  answers jsonb NOT NULL,
  plan_answers jsonb NOT NULL,
  workouts jsonb,
  meals jsonb,
  utm jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz,
  started_on date,
  CONSTRAINT quiz_plans_has_plan CHECK (workouts IS NOT NULL OR meals IS NOT NULL),
  CONSTRAINT quiz_plans_started CHECK ((started_at IS NULL) = (started_on IS NULL))
);
CREATE UNIQUE INDEX quiz_plans_one_waiting ON public.quiz_plans (user_id) WHERE started_at IS NULL;
CREATE INDEX quiz_plans_user_started_idx ON public.quiz_plans (user_id, started_at DESC);
COMMENT ON TABLE public.quiz_plans IS 'A plan saved from the public quiz: rebuilt by the server from the answers and seed, waiting until the app is first opened (started_at). Written only by the server.';
REVOKE ALL ON TABLE public.quiz_plans FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.quiz_plans TO authenticated;
GRANT ALL ON public.quiz_plans TO service_role;
ALTER TABLE public.quiz_plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own quiz plan" ON public.quiz_plans FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Starts the waiting plan once, all or nothing. A second call finds nothing waiting.
CREATE FUNCTION public.start_quiz_plan(_user_id uuid, _today date)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  q quiz_plans;
  w jsonb;
  a jsonb;
  _now timestamptz := clock_timestamp();
  _weekday int := extract(isodow FROM _today)::int - 1;
  _days smallint[];
  _plan uuid;
BEGIN
  UPDATE quiz_signups SET app_opened_at = _now WHERE user_id = _user_id AND app_opened_at IS NULL;
  SELECT * INTO q FROM quiz_plans WHERE user_id = _user_id AND started_at IS NULL FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;

  a := q.plan_answers;
  INSERT INTO plan_answers (user_id) VALUES (_user_id) ON CONFLICT (user_id) DO NOTHING;
  UPDATE plan_answers p SET
    workout_goal = CASE WHEN a ? 'workout_goal' THEN a->>'workout_goal' ELSE p.workout_goal END,
    experience   = CASE WHEN a ? 'experience' THEN a->>'experience' ELSE p.experience END,
    equipment    = CASE WHEN a ? 'equipment' THEN ARRAY(SELECT jsonb_array_elements_text(a->'equipment')) ELSE p.equipment END,
    days         = CASE WHEN a ? 'days' THEN (a->>'days')::smallint ELSE p.days END,
    meal_goal    = CASE WHEN a ? 'meal_goal' THEN a->>'meal_goal' ELSE p.meal_goal END,
    diet         = CASE WHEN a ? 'diet' THEN a->>'diet' ELSE p.diet END,
    allergies    = CASE WHEN a ? 'allergies' THEN ARRAY(SELECT jsonb_array_elements_text(a->'allergies')) ELSE p.allergies END,
    restrictions = CASE WHEN a ? 'restrictions' THEN ARRAY(SELECT jsonb_array_elements_text(a->'restrictions')) ELSE p.restrictions END,
    dislikes     = CASE WHEN a ? 'dislikes' THEN ARRAY(SELECT jsonb_array_elements_text(a->'dislikes')) ELSE p.dislikes END,
    meal_rhythm  = CASE WHEN a ? 'meal_rhythm' THEN a->>'meal_rhythm' ELSE p.meal_rhythm END
  WHERE p.user_id = _user_id;

  w := q.workouts;
  IF w IS NOT NULL THEN
    UPDATE user_plans SET status = 'stopped', updated_at = _now WHERE user_id = _user_id AND status = 'active';
    IF w->>'kind' = 'plan' THEN
      SELECT id INTO STRICT _plan FROM plans WHERE slug = w->>'planSlug';
      SELECT array_agg(d::smallint ORDER BY d::int) INTO _days FROM jsonb_array_elements_text(w->'trainingDays') d;
      INSERT INTO user_plans (user_id, plan_id, training_days, starts_on) VALUES (_user_id, _plan, _days, _today);
    ELSE
      -- Training order: from the day the app is first opened.
      SELECT array_agg(d::smallint ORDER BY (d::int - _weekday + 7) % 7) INTO _days FROM jsonb_array_elements_text(w->'trainingDays') d;
      INSERT INTO match_setups (user_id, equipment, level, goal, minutes, updated_at)
      VALUES (_user_id, ARRAY(SELECT jsonb_array_elements_text(w->'setup'->'equipment')), w->'setup'->>'level', w->'setup'->>'goal', (w->'setup'->>'minutes')::int, _now)
      ON CONFLICT (user_id) DO UPDATE SET equipment = EXCLUDED.equipment, level = EXCLUDED.level, goal = EXCLUDED.goal, minutes = EXCLUDED.minutes, updated_at = EXCLUDED.updated_at;
      INSERT INTO training_splits (user_id, split, days, starts_on, position, last_done_on, updated_at)
      VALUES (_user_id, w->>'split', _days, _today, 0, NULL, _now)
      ON CONFLICT (user_id) DO UPDATE SET split = EXCLUDED.split, days = EXCLUDED.days, starts_on = EXCLUDED.starts_on, position = 0, last_done_on = NULL, updated_at = EXCLUDED.updated_at;
    END IF;
  END IF;

  IF q.meals IS NOT NULL THEN
    -- updated_at = started_at below is how the app knows this meal plan is still the saved one.
    INSERT INTO member_meal_plans (user_id, plan_slug, started_on, updated_at) VALUES (_user_id, q.meals->>'slug', _today, _now)
    ON CONFLICT (user_id) DO UPDATE SET plan_slug = EXCLUDED.plan_slug, started_on = EXCLUDED.started_on, updated_at = EXCLUDED.updated_at;
  END IF;

  UPDATE quiz_plans SET started_at = _now, started_on = _today WHERE id = q.id;
  RETURN true;
END
$$;
REVOKE ALL ON FUNCTION public.start_quiz_plan(uuid, date) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.start_quiz_plan(uuid, date) TO service_role;