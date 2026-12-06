CREATE TABLE public.daily_workout_choices (
  user_id uuid NOT NULL,
  local_date date NOT NULL,
  focus text NOT NULL CHECK (char_length(focus) <= 40),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, local_date)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_workout_choices TO authenticated;
GRANT ALL ON public.daily_workout_choices TO service_role;
ALTER TABLE public.daily_workout_choices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Own daily workout choices" ON public.daily_workout_choices FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

CREATE TABLE public.daily_workout_push_sends (
  user_id uuid NOT NULL,
  local_date date NOT NULL,
  status text NOT NULL DEFAULT 'claimed',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, local_date)
);
GRANT ALL ON public.daily_workout_push_sends TO service_role;
ALTER TABLE public.daily_workout_push_sends ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.claim_daily_workout_push(_user_id uuid, _local_date date)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  INSERT INTO public.daily_workout_push_sends (user_id, local_date) VALUES (_user_id, _local_date)
  ON CONFLICT (user_id, local_date) DO UPDATE SET status = 'claimed', updated_at = now()
    WHERE daily_workout_push_sends.status = 'failed';
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END $$;
REVOKE EXECUTE ON FUNCTION public.claim_daily_workout_push(uuid, date) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_daily_workout_push(uuid, date) TO service_role;

ALTER TABLE public.notification_preferences ADD COLUMN IF NOT EXISTS daily_workout_enabled boolean NOT NULL DEFAULT true;