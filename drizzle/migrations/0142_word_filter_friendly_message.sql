CREATE OR REPLACE FUNCTION public.enforce_word_filter()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  col text; nv text; ov text;
  n jsonb := to_jsonb(NEW);
  o jsonb := CASE WHEN TG_OP = 'UPDATE' THEN to_jsonb(OLD) ELSE NULL END;
BEGIN
  FOREACH col IN ARRAY TG_ARGV LOOP
    nv := n ->> col;
    ov := CASE WHEN o IS NULL THEN NULL ELSE o ->> col END;
    IF nv IS NOT NULL AND (TG_OP = 'INSERT' OR nv IS DISTINCT FROM ov) AND public.text_has_blocked_words(nv) THEN
      RAISE EXCEPTION 'Some words here aren''t allowed on Pactara. Edit it and try again.'
        USING ERRCODE = 'P0001', DETAIL = 'PACTARA_BLOCKED_WORDS', HINT = TG_TABLE_NAME || '.' || col;
    END IF;
  END LOOP;
  RETURN NEW;
END $$;