CREATE OR REPLACE FUNCTION public.guard_crew_cover() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.cover_path IS DISTINCT FROM OLD.cover_path THEN
    IF auth.role() = 'service_role' AND NEW.cover_path IS NULL AND NEW.owner_id IS NOT DISTINCT FROM OLD.owner_id THEN
      RETURN NEW;
    END IF;
    IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM OLD.owner_id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN RAISE EXCEPTION 'Only the crew owner can change its cover'; END IF;
    IF NEW.cover_path IS NOT NULL AND (split_part(NEW.cover_path, '/', 1) <> OLD.id::text OR NEW.cover_path !~ '^[0-9a-f-]+/[0-9a-f-]+\.jpg$') THEN RAISE EXCEPTION 'Invalid crew cover path'; END IF;
  END IF;
  RETURN NEW;
END $$;

-- Private crew-covers bucket provisioning uses the Storage API before the first owner upload.
-- Storage bucket inserts are not supported by the migration runner.
CREATE FUNCTION public.complete_crew_cover_review(_id uuid, _expected_path text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.content_reports%ROWTYPE; g public.groups%ROWTYPE;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501'; END IF;
  SELECT * INTO r FROM public.content_reports WHERE id = _id FOR UPDATE;
  IF r.id IS NULL OR r.target_type <> 'crew' OR r.target_id IS DISTINCT FROM r.group_id THEN RAISE EXCEPTION 'Invalid crew report'; END IF;
  IF r.status <> 'open' THEN RETURN; END IF;
  SELECT * INTO g FROM public.groups WHERE id = r.target_id FOR UPDATE;
  IF g.id IS NULL THEN RAISE EXCEPTION 'Crew not found'; END IF;
  IF g.cover_path IS DISTINCT FROM _expected_path THEN RAISE EXCEPTION 'Crew cover changed. Reload the report before removing it.'; END IF;
  UPDATE public.groups SET cover_path = NULL WHERE id = g.id;
  UPDATE public.content_reports SET status = 'removed', reviewed_at = now() WHERE id = r.id;
END $$;
REVOKE ALL ON FUNCTION public.complete_crew_cover_review(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_crew_cover_review(uuid, text) TO service_role;