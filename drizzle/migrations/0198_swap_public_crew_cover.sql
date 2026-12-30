-- Adds, replaces (_expected and _new set) or removes (_new null) a public crew's cover in ONE transaction.
-- guard_crew_cover is unchanged and still checks every write: the service role may clear a cover,
-- then set one on the now-empty public crew. If the second write is refused, both roll back.
CREATE FUNCTION public.swap_public_crew_cover(_group uuid, _owner uuid, _expected text, _new text)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM public.groups
   WHERE id = _group AND owner_id = _owner AND is_public AND ended_at IS NULL AND cover_path IS NOT DISTINCT FROM _expected
   FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF _expected IS NOT NULL THEN UPDATE public.groups SET cover_path = NULL WHERE id = _group; END IF;
  IF _new IS NOT NULL THEN UPDATE public.groups SET cover_path = _new WHERE id = _group; END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.swap_public_crew_cover(uuid, uuid, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.swap_public_crew_cover(uuid, uuid, text, text) TO service_role;