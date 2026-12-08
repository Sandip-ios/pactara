ALTER TABLE public.groups ADD COLUMN cover_path text;
CREATE FUNCTION public.guard_crew_cover() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.cover_path IS DISTINCT FROM OLD.cover_path THEN
    IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM OLD.owner_id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN RAISE EXCEPTION 'Only the crew owner can change its cover'; END IF;
    IF NEW.cover_path IS NOT NULL AND (split_part(NEW.cover_path, '/', 1) <> OLD.id::text OR NEW.cover_path !~ '^[0-9a-f-]+/[0-9a-f-]+\.jpg$') THEN RAISE EXCEPTION 'Invalid crew cover path'; END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_crew_cover BEFORE UPDATE OF cover_path ON public.groups FOR EACH ROW EXECUTE FUNCTION public.guard_crew_cover();
CREATE POLICY crew_cover_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'crew-covers' AND EXISTS (SELECT 1 FROM public.groups g WHERE g.id::text = split_part(name, '/', 1) AND g.owner_id = auth.uid()));
CREATE POLICY crew_cover_replace ON storage.objects FOR UPDATE TO authenticated USING (bucket_id = 'crew-covers' AND EXISTS (SELECT 1 FROM public.groups g WHERE g.id::text = split_part(name, '/', 1) AND g.owner_id = auth.uid())) WITH CHECK (bucket_id = 'crew-covers' AND EXISTS (SELECT 1 FROM public.groups g WHERE g.id::text = split_part(name, '/', 1) AND g.owner_id = auth.uid()));
CREATE POLICY crew_cover_delete ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'crew-covers' AND EXISTS (SELECT 1 FROM public.groups g WHERE g.id::text = split_part(name, '/', 1) AND g.owner_id = auth.uid()));
CREATE POLICY crew_cover_no_direct_read ON storage.objects AS RESTRICTIVE FOR SELECT TO anon, authenticated USING (bucket_id <> 'crew-covers');
CREATE POLICY crew_cover_owner_write_guard ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated USING (bucket_id <> 'crew-covers' OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id::text = split_part(name, '/', 1) AND g.owner_id = auth.uid())) WITH CHECK (bucket_id <> 'crew-covers' OR EXISTS (SELECT 1 FROM public.groups g WHERE g.id::text = split_part(name, '/', 1) AND g.owner_id = auth.uid()));