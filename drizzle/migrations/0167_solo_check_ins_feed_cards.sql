CREATE OR REPLACE FUNCTION public.get_new_home_checkins(_ids uuid[])
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); result jsonb;
BEGIN
 IF uid IS NULL OR NOT public.is_new_version_user(uid) THEN RAISE EXCEPTION 'Not available' USING ERRCODE='42501'; END IF;
 SELECT COALESCE(jsonb_agg(jsonb_build_object(
  'id',c.id,
  'userId',c.user_id,
  'groupId',c.group_id,
  'localDate',c.checkin_date,
  'createdAt',c.created_at,
  'note',c.note,
  'activity',c.activity,
  'mood',c.mood,
  'photoUrl',c.photo_url,
  'health',c.health_workout,
  'name',p.name,
  'avatarUrl',p.avatar_url,
  'avatarColor',p.avatar_color,
  'postId',dp.id,
  'firstCheckInId',dp.check_in_id,
  'reactors',COALESCE((
   SELECT jsonb_agg(jsonb_build_object('checkInId',r.check_in_id,'userId',r.user_id,'emoji',r.emoji,'name',rp.name,'avatarUrl',rp.avatar_url,'avatarColor',rp.avatar_color) ORDER BY r.created_at,r.id)
   FROM public.post_reactions r JOIN public.profiles rp ON rp.id=r.user_id
   WHERE r.post_id=dp.id AND NOT public.safety_pair_blocked(r.user_id,uid)
  ),'[]'::jsonb),
  'comments',COALESCE((
   SELECT jsonb_agg(jsonb_build_object('checkInId',pc.check_in_id) ORDER BY pc.created_at,pc.id)
   FROM public.post_comments pc
   WHERE pc.post_id=dp.id AND NOT public.safety_pair_blocked(pc.user_id,uid)
  ),'[]'::jsonb),
  'workout',(
   SELECT jsonb_build_object(
    'title',ws.title,
    'exercises',COALESCE((ws.summary->>'exercises')::int,0),
    'sets',COALESCE((ws.summary->>'sets')::int,0),
    'minutes',COALESCE((ws.summary->>'minutes')::int,0),
    'pr',NULL,
    'prCount',COALESCE(jsonb_array_length(COALESCE(ws.summary->'prs','[]'::jsonb)),0),
    'prExercises',COALESCE((SELECT jsonb_agg(DISTINCT pr.value->>'name') FROM jsonb_array_elements(COALESCE(ws.summary->'prs','[]'::jsonb)) pr(value)),'[]'::jsonb)
   ) FROM public.workout_sessions ws
   WHERE ws.user_id=c.user_id AND ws.check_in_ids @> ARRAY[c.id] AND ws.logged_at IS NOT NULL LIMIT 1
  )
 )), '[]'::jsonb) INTO result
 FROM public.check_ins c
 JOIN public.profiles p ON p.id=c.user_id
 LEFT JOIN public.groups g ON g.id=c.group_id
 LEFT JOIN public.daily_posts dp ON dp.user_id=c.user_id AND dp.group_id IS NOT DISTINCT FROM c.group_id AND dp.local_date=c.checkin_date
 WHERE c.id=ANY(_ids) AND (c.group_id IS NULL OR g.ended_at IS NULL)
  AND NOT public.safety_pair_blocked(c.user_id,uid)
  AND (c.user_id=uid OR EXISTS(SELECT 1 FROM public.group_members gm WHERE gm.group_id=c.group_id AND gm.user_id=uid) OR public.can_view_new_shared_checkin(c.id))
  AND NOT EXISTS(SELECT 1 FROM public.hidden_posts h WHERE h.user_id=uid AND h.post_id IN(c.id,dp.id));
 RETURN result;
END $function$;