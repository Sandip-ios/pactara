-- Library exercises can now be Pactara's own ('pactara') besides RepDB's. No rows change here.
ALTER TABLE public.exercises
  DROP CONSTRAINT exercises_source_check,
  ADD CONSTRAINT exercises_source_check CHECK (source IN ('repdb', 'custom', 'pactara'));