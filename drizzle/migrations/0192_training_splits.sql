-- Days of a training split: 1 to 7 distinct weekdays (0 = Monday … 6 = Sunday), kept in training order.
CREATE OR REPLACE FUNCTION public.training_split_days_valid(_days smallint[])
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $$
  SELECT _days IS NOT NULL
    AND array_ndims(_days) = 1
    AND cardinality(_days) BETWEEN 1 AND 7
    AND _days <@ ARRAY[0,1,2,3,4,5,6]::smallint[]
    AND (SELECT count(x) = cardinality(_days) AND count(DISTINCT x) = cardinality(_days) FROM unnest(_days) AS x)
$$;

CREATE TABLE public.training_splits (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  split text NOT NULL,
  days smallint[] NOT NULL,
  starts_on date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT training_splits_split CHECK (split IN ('full','ul','ulf','ppl','mix','pair','one','gl')),
  CONSTRAINT training_splits_days CHECK (public.training_split_days_valid(days))
);
COMMENT ON TABLE public.training_splits IS 'A member''s weekly training split from the plan setup. days are weekdays (0 = Monday) in training order, starting from the start date''s weekday.';

GRANT SELECT, INSERT, UPDATE, DELETE ON public.training_splits TO authenticated;
GRANT ALL ON public.training_splits TO service_role;
ALTER TABLE public.training_splits ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own training split" ON public.training_splits FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owner inserts own training split" ON public.training_splits FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner updates own training split" ON public.training_splits FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner deletes own training split" ON public.training_splits FOR DELETE TO authenticated USING (user_id = auth.uid());

-- The plan setup asks for 1 to 7 days; the older quiz keeps using 3 to 5 in the app.
ALTER TABLE public.plan_answers DROP CONSTRAINT plan_answers_days;
ALTER TABLE public.plan_answers ADD CONSTRAINT plan_answers_days CHECK (days IS NULL OR days BETWEEN 1 AND 7);