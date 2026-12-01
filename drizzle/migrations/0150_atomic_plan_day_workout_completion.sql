ALTER TABLE public.plan_workout_logs ADD COLUMN session_id uuid REFERENCES public.workout_sessions(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX plan_workout_logs_one_session ON public.plan_workout_logs(session_id) WHERE session_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.complete_plan_day(_user_plan_id uuid, _week integer, _day integer, _session_id uuid DEFAULT NULL, _check_in_ids uuid[] DEFAULT '{}')
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  _run public.user_plans%ROWTYPE;
  _plan public.plans%ROWTYPE;
  _session public.workout_sessions%ROWTYPE;
  _logged_at timestamptz;
  _next_week integer;
  _next_day integer;
  _completed boolean;
  _ci uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
  IF _week < 1 OR _day < 1 THEN RAISE EXCEPTION 'Invalid plan day'; END IF;
  SELECT * INTO _run FROM public.user_plans WHERE id = _user_plan_id AND user_id = auth.uid() FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Plan run is unavailable'; END IF;
  SELECT * INTO _plan FROM public.plans WHERE id = _run.plan_id;
  IF _week > _plan.weeks OR _day > _plan.days_per_week THEN RAISE EXCEPTION 'Invalid plan day'; END IF;
  IF _session_id IS NOT NULL THEN
    SELECT * INTO _session FROM public.workout_sessions WHERE id = _session_id AND user_id = auth.uid() FOR UPDATE;
    IF NOT FOUND OR _session.logged_at IS NULL OR _session.status <> 'completed' THEN RAISE EXCEPTION 'Finished workout is required'; END IF;
    IF _session.summary->'plan'->>'name' IS DISTINCT FROM _plan.name
      OR (_session.summary->'plan'->>'week')::integer IS DISTINCT FROM _week
      OR (_session.summary->'plan'->>'day')::integer IS DISTINCT FROM _day
      OR _session.logged_at < _run.started_at THEN RAISE EXCEPTION 'Workout does not belong to this plan day'; END IF;
    IF EXISTS (SELECT 1 FROM public.plan_workout_logs WHERE session_id = _session_id AND (user_plan_id <> _user_plan_id OR week <> _week OR day_number <> _day)) THEN RAISE EXCEPTION 'Workout already counted'; END IF;
  END IF;
  FOREACH _ci IN ARRAY COALESCE(_check_in_ids, '{}') LOOP
    IF NOT EXISTS (SELECT 1 FROM public.check_ins WHERE id = _ci AND user_id = auth.uid()) THEN RAISE EXCEPTION 'Check-in is unavailable'; END IF;
    IF EXISTS (SELECT 1 FROM public.plan_workout_logs WHERE check_in_id = _ci AND (user_plan_id <> _user_plan_id OR week <> _week OR day_number <> _day)) THEN RAISE EXCEPTION 'Check-in already attached'; END IF;
  END LOOP;
  SELECT min(completed_at) INTO _logged_at FROM public.plan_workout_logs WHERE user_plan_id = _user_plan_id AND week = _week AND day_number = _day;
  _completed := _week = _plan.weeks AND _day = _plan.days_per_week;
  _next_week := CASE WHEN _day = _plan.days_per_week AND NOT _completed THEN _week + 1 ELSE _week END;
  _next_day := CASE WHEN _completed THEN _day WHEN _day = _plan.days_per_week THEN 1 ELSE _day + 1 END;
  IF _logged_at IS NULL THEN
    IF _run.status <> 'active' OR _run.current_week <> _week OR _run.next_day <> _day THEN RETURN NULL; END IF;
    _logged_at := COALESCE(_session.logged_at, now());
    INSERT INTO public.plan_workout_logs(user_plan_id, week, day_number, completed_at, session_id)
      VALUES (_user_plan_id, _week, _day, _logged_at, _session_id);
    UPDATE public.user_plans SET current_week = _next_week, next_day = _next_day,
      status = CASE WHEN _completed THEN 'completed' ELSE 'active' END,
      completed_at = CASE WHEN _completed THEN _logged_at ELSE completed_at END
      WHERE id = _user_plan_id;
  END IF;
  FOREACH _ci IN ARRAY COALESCE(_check_in_ids, '{}') LOOP
    INSERT INTO public.plan_workout_logs(user_plan_id, week, day_number, check_in_id, completed_at)
      VALUES (_user_plan_id, _week, _day, _ci, _logged_at) ON CONFLICT (check_in_id) DO NOTHING;
  END LOOP;
  RETURN jsonb_build_object('slug', _plan.slug, 'planName', _plan.name, 'completed', _completed, 'nextWeek', _next_week, 'nextDay', _next_day);
END $$;
REVOKE ALL ON FUNCTION public.complete_plan_day(uuid, integer, integer, uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_plan_day(uuid, integer, integer, uuid, uuid[]) TO authenticated, service_role;