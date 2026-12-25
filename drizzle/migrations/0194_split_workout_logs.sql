-- One row per member per local date for a finished split workout, so past weeks show what was really trained.
CREATE TABLE public.split_workout_logs (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  local_date date NOT NULL,
  split text NOT NULL,
  part text NOT NULL,
  minutes smallint,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, local_date),
  CONSTRAINT split_workout_logs_minutes CHECK (minutes IS NULL OR minutes BETWEEN 1 AND 600),
  CONSTRAINT split_workout_logs_text CHECK (char_length(split) BETWEEN 1 AND 20 AND char_length(part) BETWEEN 1 AND 40)
);
COMMENT ON TABLE public.split_workout_logs IS 'A finished workout of a member''s training split on their local date (written when the split moves on). Kept when the split changes or stops.';

GRANT SELECT, INSERT, DELETE ON public.split_workout_logs TO authenticated;
GRANT ALL ON public.split_workout_logs TO service_role;
ALTER TABLE public.split_workout_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own split workouts" ON public.split_workout_logs FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owner adds own split workouts" ON public.split_workout_logs FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner removes own split workouts" ON public.split_workout_logs FOR DELETE TO authenticated USING (user_id = auth.uid());

-- Same definition as in 0193 (edited there before going live): training weekdays are shared only inside crews that are still running.
CREATE OR REPLACE FUNCTION public.crew_split_days()
RETURNS TABLE(user_id uuid, days smallint[], starts_on date)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT s.user_id, s.days, s.starts_on
  FROM training_splits s
  WHERE s.user_id = auth.uid()
     OR EXISTS (
       SELECT 1 FROM group_members mine
       JOIN group_members theirs ON theirs.group_id = mine.group_id
       JOIN groups g ON g.id = mine.group_id
       WHERE mine.user_id = auth.uid() AND theirs.user_id = s.user_id
         AND g.ended_at IS NULL
         AND crew_participant(g.is_public, g.owner_id, mine.user_id)
         AND crew_participant(g.is_public, g.owner_id, theirs.user_id)
     )
$$;
REVOKE ALL ON FUNCTION public.crew_split_days() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.crew_split_days() TO authenticated;