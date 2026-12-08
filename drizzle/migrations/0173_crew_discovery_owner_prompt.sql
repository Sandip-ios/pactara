ALTER TABLE public.groups ADD COLUMN discovery_prompt_seen_at timestamptz;
COMMENT ON COLUMN public.groups.discovery_prompt_seen_at IS 'First time the current owner was shown the one-time findability prompt; dismissal counts as seen.';
CREATE FUNCTION public.claim_crew_discovery_prompt(_group_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE g public.groups; u uuid := auth.uid();
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
 SELECT * INTO g FROM public.groups WHERE id = _group_id FOR UPDATE;
 IF NOT FOUND OR g.owner_id IS DISTINCT FROM u OR g.ended_at IS NOT NULL OR g.kind <> 'group' OR g.discoverable OR g.discovery_prompt_seen_at IS NOT NULL OR NOT public.is_new_version_user(u) OR (SELECT count(*) FROM public.group_members WHERE group_id = g.id) <= 1 THEN
  RETURN jsonb_build_object('show', false);
 END IF;
 UPDATE public.groups SET discovery_prompt_seen_at = now() WHERE id = g.id;
 RETURN jsonb_build_object('show', true, 'name', g.name, 'about', g.about);
END $$;
REVOKE ALL ON FUNCTION public.claim_crew_discovery_prompt(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_crew_discovery_prompt(uuid) TO authenticated, service_role;