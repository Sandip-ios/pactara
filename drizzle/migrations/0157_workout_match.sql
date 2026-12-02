CREATE TABLE public.match_setups (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  equipment text[] NOT NULL DEFAULT '{}',
  level text NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner','intermediate','advanced')),
  goal text NOT NULL DEFAULT 'muscle' CHECK (goal IN ('muscle','strength','fat','active')),
  minutes integer CHECK (minutes IN (20,30,45,60)),
  completed_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.match_setups TO authenticated;
GRANT ALL ON public.match_setups TO service_role;
ALTER TABLE public.match_setups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own match setup" ON public.match_setups FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.match_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL,
  focus text[] NOT NULL DEFAULT '{}',
  signature text NOT NULL,
  workout_id uuid,
  action text NOT NULL CHECK (action IN ('shown','match','skip','start','save')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX match_history_user_created_idx ON public.match_history (user_id, created_at DESC);
GRANT SELECT, INSERT, DELETE ON public.match_history TO authenticated;
GRANT ALL ON public.match_history TO service_role;
ALTER TABLE public.match_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own match history read" ON public.match_history FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Own match history insert" ON public.match_history FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Own match history delete" ON public.match_history FOR DELETE TO authenticated USING (user_id = auth.uid());