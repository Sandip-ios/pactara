CREATE TABLE public.android_waitlist (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  source text,
  CONSTRAINT android_waitlist_email CHECK (email = lower(btrim(email)) AND char_length(email) BETWEEN 3 AND 254 AND position('@' in email) > 1),
  CONSTRAINT android_waitlist_source CHECK (source IS NULL OR char_length(source) <= 100)
);
CREATE INDEX android_waitlist_created_at_idx ON public.android_waitlist (created_at);
COMMENT ON TABLE public.android_waitlist IS 'Emails left on the public quiz by Android visitors, used only to tell them when Pactara is on Android. Written only by the server (src/lib/quiz/quiz.functions.ts).';
COMMENT ON COLUMN public.android_waitlist.source IS 'utm_source of the link they came from.';
REVOKE ALL ON TABLE public.android_waitlist FROM PUBLIC, anon, authenticated;
GRANT ALL ON TABLE public.android_waitlist TO service_role;
ALTER TABLE public.android_waitlist ENABLE ROW LEVEL SECURITY;