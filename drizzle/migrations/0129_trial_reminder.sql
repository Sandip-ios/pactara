ALTER TABLE public.subscriptions
  ADD COLUMN IF NOT EXISTS trial_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS auto_renew_off_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_reminder_sent_at timestamptz;

UPDATE public.subscriptions
SET trial_ends_at = expires_at
WHERE period_type = 'TRIAL' AND expires_at > now() AND trial_ends_at IS NULL;

CREATE INDEX IF NOT EXISTS subscriptions_trial_due_idx
  ON public.subscriptions (trial_ends_at)
  WHERE period_type = 'TRIAL' AND trial_reminder_sent_at IS NULL;