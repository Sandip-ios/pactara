ALTER TABLE public.profiles ADD COLUMN privacy_chosen_at timestamptz;
UPDATE public.profiles SET privacy_chosen_at = now() WHERE app_version = 'new';
DROP FUNCTION public.get_my_app_prefs();
CREATE FUNCTION public.get_my_app_prefs()
RETURNS TABLE (app_version text, new_version_enabled boolean, username text, bio text, birthday date, is_private boolean, interests text[], new_version_seen_at timestamptz, privacy_chosen_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT p.app_version, p.new_version_enabled, p.username, p.bio, p.birthday, p.is_private, p.interests, p.new_version_seen_at, p.privacy_chosen_at FROM public.profiles p WHERE p.id = auth.uid()
$$;
REVOKE ALL ON FUNCTION public.get_my_app_prefs() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_my_app_prefs() TO authenticated;
CREATE FUNCTION public.choose_profile_privacy(private boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF auth.uid() IS NULL OR private IS NULL THEN RAISE EXCEPTION 'Authentication and privacy required'; END IF;
 PERFORM public.set_profile_privacy(private);
 UPDATE public.profiles SET privacy_chosen_at = now() WHERE id = auth.uid();
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile not found'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.choose_profile_privacy(boolean) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.choose_profile_privacy(boolean) TO authenticated;
