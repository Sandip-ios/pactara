ALTER TABLE public.evening_push_sends
  DROP CONSTRAINT IF EXISTS evening_push_sends_source_check;

ALTER TABLE public.evening_push_sends
  ADD CONSTRAINT evening_push_sends_source_check
  CHECK (source IN ('last_call', 'streak_risk', 'daily_reminder', 'solo_reminder'));

COMMENT ON COLUMN public.evening_push_sends.source IS 'Which evening push used the night: 8 PM last call, 9 PM crew streak at risk, a personal daily reminder set between 8:00 and 9:59 PM, or the 9 PM solo check-in reminder.';