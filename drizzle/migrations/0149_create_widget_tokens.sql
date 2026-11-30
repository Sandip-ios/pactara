CREATE TABLE public.widget_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
CREATE INDEX widget_tokens_user_id_idx ON public.widget_tokens (user_id);
GRANT SELECT, UPDATE ON public.widget_tokens TO authenticated;
GRANT ALL ON public.widget_tokens TO service_role;
ALTER TABLE public.widget_tokens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Owners read their widget tokens" ON public.widget_tokens FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Owners revoke their widget tokens" ON public.widget_tokens FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);