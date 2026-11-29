CREATE OR REPLACE FUNCTION public.word_filter_normalize(_t text)
RETURNS text LANGUAGE sql STABLE SET search_path = public, extensions AS $$
  SELECT regexp_replace(
           regexp_replace(
             translate(
               regexp_replace(lower(extensions.unaccent(coalesce(_t, ''))), '[!|](?=[a-z0-9@$])', 'i', 'g'),
               '0134@$57', 'oieaasst'),
             '[''’`]', '', 'g'),
           '\s+', ' ', 'g')
$$;