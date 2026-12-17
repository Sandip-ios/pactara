CREATE FUNCTION public.get_cheer_people(_kind text, _id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE u uuid := auth.uid(); c record; dp record; dp_id uuid; first_id uuid; result jsonb;
BEGIN
 IF u IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
 IF _kind = 'post' THEN
  -- Camera-roll post: the same rule the cheers table uses for reads.
  IF NOT public.can_see_social_post(_id, u) THEN RAISE EXCEPTION 'Post unavailable' USING ERRCODE = '42501'; END IF;
 ELSIF _kind = 'checkin' THEN
  -- One check-in card: the audience rule Home and crew feeds share; the owner always sees their own.
  SELECT * INTO c FROM public.check_ins WHERE id = _id;
  IF NOT FOUND OR NOT (c.user_id = u OR public.can_use_home_checkin(_id)) THEN RAISE EXCEPTION 'Check-in unavailable' USING ERRCODE = '42501'; END IF;
  SELECT d.id, d.check_in_id INTO dp_id, first_id FROM public.daily_posts d
   WHERE d.user_id = c.user_id AND d.group_id IS NOT DISTINCT FROM c.group_id AND d.local_date = c.checkin_date LIMIT 1;
 ELSIF _kind = 'day' THEN
  -- A crew update card: crew members of an active crew, or viewers of a solo day.
  SELECT * INTO dp FROM public.daily_posts WHERE id = _id;
  IF NOT FOUND
   OR public.safety_pair_blocked(u, dp.user_id)
   OR EXISTS (SELECT 1 FROM public.hidden_posts h WHERE h.user_id = u AND h.post_id = dp.id)
   OR NOT (CASE WHEN dp.group_id IS NULL THEN public.can_view_solo_daily_post(dp.id)
       ELSE public.crew_is_active(dp.group_id) AND EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id = dp.group_id AND gm.user_id = u) END)
  THEN RAISE EXCEPTION 'Post unavailable' USING ERRCODE = '42501'; END IF;
  dp_id := dp.id;
 ELSE
  RAISE EXCEPTION 'Invalid kind';
 END IF;

 WITH src AS (
  SELECT s.user_id, s.created_at FROM public.social_post_cheers s WHERE _kind = 'post' AND s.post_id = _id
  UNION ALL
  -- Unscoped (older) cheers belong to the day's first check-in only.
  SELECT r.user_id, r.created_at FROM public.post_reactions r
   WHERE _kind <> 'post' AND r.post_id = dp_id
    AND (_kind = 'day' OR r.check_in_id = _id OR (r.check_in_id IS NULL AND first_id = _id))
 ), people AS (
  SELECT s.user_id, max(s.created_at) AS at FROM src s
   WHERE NOT public.safety_pair_blocked(u, s.user_id)
   GROUP BY s.user_id ORDER BY max(s.created_at) DESC, s.user_id LIMIT 200
 )
 SELECT coalesce(jsonb_agg(jsonb_build_object(
   'id', q.id,
   'name', coalesce(nullif(trim(q.name), ''), q.username, 'Member'),
   'username', q.username,
   'avatar', q.avatar_url,
   'avatarColor', q.avatar_color,
   'isSelf', q.id = u,
   'relationship', coalesce(g.gp->>'relationship', 'none'),
   'canFollow', coalesce((g.gp->>'can_follow')::boolean, false),
   'at', x.at) ORDER BY x.at DESC, q.id), '[]'::jsonb)
  INTO result
  FROM people x JOIN public.profiles q ON q.id = x.user_id
  LEFT JOIN LATERAL (SELECT public.get_profile(q.id::text) AS gp WHERE q.id <> u) g ON true;
 RETURN result;
END $$;

REVOKE ALL ON FUNCTION public.get_cheer_people(text, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_cheer_people(text, uuid) TO authenticated;