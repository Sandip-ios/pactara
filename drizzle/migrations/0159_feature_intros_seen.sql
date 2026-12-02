ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS feature_intros_seen text[];
COMMENT ON COLUMN public.profiles.feature_intros_seen IS 'Ids of one-time feature intro sheets the member has seen (e.g. workout-match-2026-12). Private: read/write via get_my_feature_intros / mark_feature_intro_seen.';
CREATE OR REPLACE FUNCTION public.get_my_feature_intros()
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(p.feature_intros_seen, '{}'::text[]) FROM public.profiles p WHERE p.id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.get_my_feature_intros() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_feature_intros() TO authenticated;
CREATE OR REPLACE FUNCTION public.mark_feature_intro_seen(intro_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL OR intro_id IS NULL OR length(intro_id) = 0 OR length(intro_id) > 64 THEN
    RAISE EXCEPTION 'Invalid request';
  END IF;
  UPDATE public.profiles
     SET feature_intros_seen = CASE WHEN intro_id = ANY(coalesce(feature_intros_seen, '{}')) THEN feature_intros_seen
                                    ELSE array_append(coalesce(feature_intros_seen, '{}'), intro_id) END
   WHERE id = auth.uid();
END $$;
REVOKE ALL ON FUNCTION public.mark_feature_intro_seen(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.mark_feature_intro_seen(text) TO authenticated;