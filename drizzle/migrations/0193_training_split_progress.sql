ALTER TABLE public.training_splits
  ADD COLUMN position smallint NOT NULL DEFAULT 0,
  ADD COLUMN last_done_on date;
ALTER TABLE public.training_splits ADD CONSTRAINT training_splits_position CHECK (position >= 0);
COMMENT ON COLUMN public.training_splits.position IS 'How many workouts into the split''s pattern the member is; the next training day trains pattern[position mod length], so a missed workout carries over.';
COMMENT ON COLUMN public.training_splits.last_done_on IS 'The member''s local date of the last finished split workout; position advances at most once per local day.';

-- Crew screens only need to know which weekdays a crewmate trains (a split rest day counts as a crew rest day).
CREATE FUNCTION public.crew_split_days()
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
       -- Only people in a crew with you now: crews that ended don't count, nor does a public crew's owner.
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