CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;

CREATE TABLE public.blocked_terms (
  term text PRIMARY KEY CHECK (term ~ '^[a-z]+( [a-z]+)*$'),
  category text NOT NULL CHECK (category IN ('slur','hate','harassment','threat')),
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE public.blocked_terms IS 'Offensive-word filter config. Slurs/hate/sexual harassment filtered from LDNOOBW (en) plus Wikipedia ethnic/ableist slur lists; threat phrases written by Pactara. Everyday profanity is intentionally absent.';
GRANT ALL ON public.blocked_terms TO service_role;
ALTER TABLE public.blocked_terms ENABLE ROW LEVEL SECURITY;

-- Must match normalizeForFilter in src/lib/word-filter.ts
CREATE OR REPLACE FUNCTION public.word_filter_normalize(_t text)
RETURNS text LANGUAGE sql STABLE SET search_path = public, extensions AS $$
  SELECT regexp_replace(
           regexp_replace(
             translate(lower(extensions.unaccent(coalesce(_t, ''))), '01!|3@4$57', 'oiiieaasst'),
             '[''’`]', '', 'g'),
           '\s+', ' ', 'g')
$$;

-- Must match termPattern in src/lib/word-filter.ts
CREATE OR REPLACE FUNCTION public.word_filter_term_pattern(_term text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE WHEN position(' ' in _term) = 0 THEN
    '(' || (SELECT string_agg(l || '+', '[._-]?' ORDER BY n) FROM regexp_split_to_table(_term, '') WITH ORDINALITY AS c(l, n))
    || '|' || (SELECT string_agg(l || '+', '[ ._-]+' ORDER BY n) FROM regexp_split_to_table(_term, '') WITH ORDINALITY AS c(l, n))
    || ')(e?s)?'
  ELSE
    (SELECT string_agg(
       (SELECT string_agg(l || '+', '[._-]?' ORDER BY n) FROM regexp_split_to_table(w, '') WITH ORDINALITY AS c(l, n)),
       '[ ._-]+' ORDER BY wn)
     FROM regexp_split_to_table(_term, ' ') WITH ORDINALITY AS ws(w, wn))
  END
$$;

CREATE OR REPLACE FUNCTION public.text_has_blocked_words(_t text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public, extensions AS $$
  SELECT CASE WHEN _t IS NULL OR btrim(_t) = '' THEN false ELSE
    public.word_filter_normalize(_t) ~ (
      '(^|[^a-z])(' || (SELECT string_agg(public.word_filter_term_pattern(term), '|' ORDER BY length(term) DESC) FROM public.blocked_terms) || ')([^a-z]|$)')
  END
$$;
REVOKE ALL ON FUNCTION public.text_has_blocked_words(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.text_has_blocked_words(text) TO authenticated, anon, service_role;

-- The client builds the same pattern for instant feedback; the triggers below are the source of truth.
CREATE OR REPLACE FUNCTION public.get_blocked_terms()
RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT coalesce(array_agg(term ORDER BY term), '{}') FROM public.blocked_terms
$$;
REVOKE ALL ON FUNCTION public.get_blocked_terms() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_blocked_terms() TO authenticated, anon, service_role;

-- Trigger: TG_ARGV lists the text columns to check. Only new or changed values are checked, so existing content is untouched.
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
      RAISE EXCEPTION 'PACTARA_BLOCKED_WORDS'
        USING ERRCODE = 'P0001', DETAIL = 'Some words here aren''t allowed on Pactara.', HINT = TG_TABLE_NAME || '.' || col;
    END IF;
  END LOOP;
  RETURN NEW;
END $$;

CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.social_post_comments FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('body');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.post_comments FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('body');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.social_posts FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('caption');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.check_ins FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('note', 'activity');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.daily_thoughts FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('text');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.group_messages FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('body');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.groups FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('name', 'about', 'goal', 'pact_promise');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.group_members FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('personal_goal');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('name', 'username', 'bio');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.shared_workouts FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('name');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.workouts FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('name');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.workout_sessions FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('title');
CREATE TRIGGER word_filter BEFORE INSERT OR UPDATE ON public.meals FOR EACH ROW EXECUTE FUNCTION public.enforce_word_filter('name');

INSERT INTO public.blocked_terms (term, category) VALUES
('abo', 'slur'),('beaner', 'slur'),('bulldyke', 'slur'),('carpet muncher', 'slur'),('carpetmuncher', 'slur'),('chink', 'slur'),('christ killer', 'slur'),('coon', 'slur'),('dago', 'slur'),('darkie', 'slur'),('dyke', 'slur'),('fag', 'slur'),('faggot', 'slur'),('faggy', 'slur'),('fudge packer', 'slur'),('fudgepacker', 'slur'),('golliwog', 'slur'),('gook', 'slur'),('heeb', 'slur'),('honkey', 'slur'),('hymie', 'slur'),('jigaboo', 'slur'),('jiggaboo', 'slur'),('jiggerboo', 'slur'),('jungle bunny', 'slur'),('kike', 'slur'),('kyke', 'slur'),('mong', 'slur'),('mongoloid', 'slur'),('muzzie', 'slur'),('nig nog', 'slur'),('nigga', 'slur'),('niggah', 'slur'),('nigger', 'slur'),('paki', 'slur'),('pikey', 'slur'),('poofter', 'slur'),('porch monkey', 'slur'),('raghead', 'slur'),('retard', 'slur'),('retarded', 'slur'),('sandnigger', 'slur'),('shemale', 'slur'),('slanteye', 'slur'),('spastic', 'slur'),('spaz', 'slur'),('spic', 'slur'),('towelhead', 'slur'),('tranny', 'slur'),('trannie', 'slur'),('wetback', 'slur'),('wog', 'slur'),('wop', 'slur'),('zipperhead', 'slur'),
('gas the jews', 'hate'),('heil hitler', 'hate'),('nambla', 'hate'),('sieg heil', 'hate'),('swastika', 'hate'),('white power', 'hate'),
('camslut', 'harassment'),('camwhore', 'harassment'),('date rape', 'harassment'),('daterape', 'harassment'),('jail bait', 'harassment'),('jailbait', 'harassment'),('rape', 'harassment'),('raped', 'harassment'),('raping', 'harassment'),('rapist', 'harassment'),('send nudes', 'harassment'),('show me your tits', 'harassment'),('slut', 'harassment'),('suck my cock', 'harassment'),('suck my dick', 'harassment'),('whore', 'harassment'),('i will rape you', 'harassment'),
('kys', 'threat'),('kill yourself', 'threat'),('kill your self', 'threat'),('kill urself', 'threat'),('kill ur self', 'threat'),('go kill yourself', 'threat'),('hang yourself', 'threat'),('neck yourself', 'threat'),('drink bleach', 'threat'),('slit your wrists', 'threat'),('i will kill you', 'threat'),('ill kill you', 'threat'),('im going to kill you', 'threat'),('im gonna kill you', 'threat'),('i will murder you', 'threat'),('i hope you die', 'threat'),('you should die', 'threat'),('you deserve to die', 'threat')
ON CONFLICT (term) DO NOTHING;