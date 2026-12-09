CREATE OR REPLACE FUNCTION public.guard_crew_cover()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NEW.cover_path IS DISTINCT FROM OLD.cover_path THEN
    IF auth.role() = 'service_role' AND NEW.cover_path IS NULL AND NEW.owner_id IS NOT DISTINCT FROM OLD.owner_id THEN
      RETURN NEW;
    END IF;
    IF auth.role() = 'service_role' AND OLD.cover_path IS NULL AND NEW.cover_path IS NOT NULL
       AND OLD.is_public AND OLD.ended_at IS NULL AND NEW.owner_id IS NOT DISTINCT FROM OLD.owner_id
       AND split_part(NEW.cover_path, '/', 1) = OLD.id::text AND NEW.cover_path ~ '^[0-9a-f-]+/[0-9a-f-]+\.jpg$' THEN
      RETURN NEW;
    END IF;
    IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM OLD.owner_id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN RAISE EXCEPTION 'Only the crew owner can change its cover'; END IF;
    IF NEW.cover_path IS NOT NULL AND (split_part(NEW.cover_path, '/', 1) <> OLD.id::text OR NEW.cover_path !~ '^[0-9a-f-]+/[0-9a-f-]+\.jpg$') THEN RAISE EXCEPTION 'Invalid crew cover path'; END IF;
  END IF;
  RETURN NEW;
END $function$;