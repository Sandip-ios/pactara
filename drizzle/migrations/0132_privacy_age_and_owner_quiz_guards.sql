-- A profile without a birthday is never public. Backfill before enforcing the invariant.
UPDATE public.profiles
SET is_private = true
WHERE birthday IS NULL AND is_private = false;

CREATE OR REPLACE FUNCTION public.enforce_profile_teen_privacy()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.birthday IS NOT NULL
     AND NEW.birthday > (CURRENT_DATE - interval '13 years')::date THEN
    RAISE EXCEPTION 'You need to be at least 13' USING ERRCODE = '23514';
  END IF;

  IF NEW.birthday IS NULL
     OR NEW.birthday > (CURRENT_DATE - interval '18 years')::date THEN
    NEW.is_private := true;
  END IF;
  RETURN NEW;
END
$$;

CREATE OR REPLACE FUNCTION public.set_profile_privacy(private boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR private IS NULL THEN
    RAISE EXCEPTION 'Authentication and privacy required';
  END IF;
  IF NOT private AND NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND birthday IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Add your birthday before making your profile public'
      USING ERRCODE = '23514';
  END IF;
  UPDATE public.profiles SET is_private = private WHERE id = auth.uid();
END
$$;

-- Column privileges no longer expose quiz answers to crewmates or other members.
REVOKE SELECT (plan_quiz) ON public.profiles FROM authenticated, anon;

CREATE OR REPLACE FUNCTION public.get_my_plan_quiz()
RETURNS jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT p.plan_quiz FROM public.profiles p WHERE p.id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.save_my_plan_quiz(answers jsonb)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  IF answers IS NULL OR jsonb_typeof(answers) <> 'object' THEN
    RAISE EXCEPTION 'Quiz answers must be an object' USING ERRCODE = '23514';
  END IF;
  UPDATE public.profiles SET plan_quiz = answers WHERE id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
END
$$;

REVOKE ALL ON FUNCTION public.get_my_plan_quiz() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_my_plan_quiz(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_plan_quiz() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_my_plan_quiz(jsonb) TO authenticated;

COMMENT ON COLUMN public.profiles.plan_quiz IS
  'Owner-only Find your plan answers. Authenticated clients use get_my_plan_quiz and save_my_plan_quiz; other members have no column read privilege.';