ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS signup_flow text;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_signup_flow_check CHECK (signup_flow IS NULL OR signup_flow IN ('new'));
COMMENT ON COLUMN public.profiles.signup_flow IS 'new = account made through the new signup (Get started card). Null for everyone else.';

CREATE TABLE public.get_started (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  rows text[] NOT NULL,
  prior_plan boolean NOT NULL DEFAULT false,
  prior_meal_plan boolean NOT NULL DEFAULT false,
  how_it_works_done_at timestamptz,
  hidden_at timestamptz,
  all_done_shown_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT get_started_rows CHECK (rows <@ ARRAY['workout','meal','how']::text[])
);
GRANT SELECT, INSERT, UPDATE ON public.get_started TO authenticated;
GRANT ALL ON public.get_started TO service_role;
ALTER TABLE public.get_started ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owner reads own get started" ON public.get_started FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY "Owner inserts own get started" ON public.get_started FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "Owner updates own get started" ON public.get_started FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());