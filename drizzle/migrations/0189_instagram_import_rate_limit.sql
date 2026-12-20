CREATE TABLE public.instagram_import_claims (
  bucket text NOT NULL CHECK (char_length(bucket) BETWEEN 3 AND 100),
  hour timestamptz NOT NULL,
  imports integer NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, hour)
);
CREATE INDEX instagram_import_claims_hour_idx ON public.instagram_import_claims (hour);
GRANT ALL ON public.instagram_import_claims TO service_role;
ALTER TABLE public.instagram_import_claims ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.instagram_import_claims IS 'Hourly Instagram import counter per member ("member:<id>") or per hashed IP ("ip:<hash>"). No policies on purpose: service role only, through claim_instagram_import.';

CREATE FUNCTION public.claim_instagram_import(_bucket text, _limit integer DEFAULT 10)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE n integer;
BEGIN
  IF _bucket IS NULL OR char_length(_bucket) NOT BETWEEN 3 AND 100 OR _limit IS NULL OR _limit < 1 THEN
    RETURN false;
  END IF;
  DELETE FROM public.instagram_import_claims WHERE hour < now() - interval '2 days';
  INSERT INTO public.instagram_import_claims (bucket, hour, imports)
  VALUES (_bucket, date_trunc('hour', now()), 1)
  ON CONFLICT (bucket, hour) DO UPDATE SET imports = instagram_import_claims.imports + 1
    WHERE instagram_import_claims.imports < _limit
  RETURNING imports INTO n;
  RETURN n IS NOT NULL;
END $$;
REVOKE ALL ON FUNCTION public.claim_instagram_import(text, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_instagram_import(text, integer) TO service_role;