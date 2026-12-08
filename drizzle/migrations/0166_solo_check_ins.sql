ALTER TABLE public.check_ins ALTER COLUMN group_id DROP NOT NULL;
ALTER TABLE public.daily_posts ALTER COLUMN group_id DROP NOT NULL;
COMMENT ON COLUMN public.check_ins.group_id IS 'NULL = a solo ("Just me") check-in by a member with no active crew.';
CREATE UNIQUE INDEX IF NOT EXISTS check_ins_attempt_solo ON public.check_ins(user_id, attempt_id) WHERE group_id IS NULL AND attempt_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS check_ins_solo_user_day_idx ON public.check_ins(user_id, checkin_date) WHERE group_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS daily_posts_solo_day ON public.daily_posts(user_id, local_date) WHERE group_id IS NULL;
DROP POLICY IF EXISTS "Own solo check-ins" ON public.check_ins;
CREATE POLICY "Own solo check-ins" ON public.check_ins FOR SELECT TO authenticated USING (group_id IS NULL AND user_id = auth.uid());
DROP POLICY IF EXISTS "Own solo daily posts" ON public.daily_posts;
CREATE POLICY "Own solo daily posts" ON public.daily_posts FOR SELECT TO authenticated USING (group_id IS NULL AND user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.post_solo_check_in_attempt(_attempt uuid, _date date, _note text, _photo text, _mood text, _activity text, _share boolean, _meal uuid)
RETURNS TABLE(check_in_id uuid, is_new boolean, counted boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); cid uuid; prior boolean; stamp timestamptz := clock_timestamp();
BEGIN
 IF uid IS NULL OR _attempt IS NULL OR _date IS NULL THEN RAISE EXCEPTION 'Invalid check-in'; END IF;
 IF EXISTS (SELECT 1 FROM public.group_members gm JOIN public.groups g ON g.id = gm.group_id WHERE gm.user_id = uid AND g.ended_at IS NULL) THEN RAISE EXCEPTION 'Pick a crew to check in to'; END IF;
 IF _meal IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.meals m WHERE m.id = _meal AND m.user_id = uid) THEN RAISE EXCEPTION 'Invalid meal'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || _attempt::text, 0));
 SELECT c.id INTO cid FROM public.check_ins c WHERE c.user_id = uid AND c.group_id IS NULL AND c.attempt_id = _attempt;
 IF cid IS NOT NULL THEN
  check_in_id := cid; is_new := false;
  counted := NOT EXISTS (SELECT 1 FROM public.check_ins c WHERE c.user_id = uid AND c.group_id IS NULL AND c.checkin_date = _date AND c.id <> cid AND c.created_at < (SELECT created_at FROM public.check_ins WHERE id = cid));
  RETURN NEXT; RETURN;
 END IF;
 prior := EXISTS (SELECT 1 FROM public.check_ins c WHERE c.user_id = uid AND c.group_id IS NULL AND c.checkin_date = _date);
 INSERT INTO public.check_ins (user_id, group_id, checkin_date, note, photo_url, mood, activity, share_with_followers, meal_id, attempt_id, created_at)
 VALUES (uid, NULL, _date, left(_note,500), _photo, left(_mood,40), left(_activity,40), coalesce(_share,false), _meal, _attempt, stamp) RETURNING id INTO cid;
 INSERT INTO public.daily_posts (user_id, group_id, local_date, check_in_id, check_in_missed) VALUES (uid, NULL, _date, cid, false)
 ON CONFLICT (user_id, local_date) WHERE group_id IS NULL DO UPDATE SET check_in_id = coalesce(public.daily_posts.check_in_id, EXCLUDED.check_in_id), check_in_missed = false;
 check_in_id := cid; is_new := true; counted := NOT prior; RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION public.post_solo_check_in_attempt(uuid,date,text,text,text,text,boolean,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.post_solo_check_in_attempt(uuid,date,text,text,text,text,boolean,uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.get_new_home_refs(_tab text, _before jsonb DEFAULT NULL::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid:=auth.uid(); result jsonb;
BEGIN
 IF uid IS NULL OR NOT public.is_new_version_user(uid) THEN RAISE EXCEPTION 'Not available' USING ERRCODE='42501'; END IF;
 IF _tab NOT IN ('following','for-you') THEN RAISE EXCEPTION 'Invalid tab'; END IF;
 WITH crews AS (SELECT gm.group_id, g.name, g.kind, (SELECT count(*) FROM public.group_members m WHERE m.group_id=gm.group_id) members FROM public.group_members gm JOIN public.groups g ON g.id=gm.group_id WHERE gm.user_id=uid AND g.ended_at IS NULL),
 peers AS (SELECT DISTINCT gm.user_id FROM public.group_members gm JOIN crews cr ON cr.group_id=gm.group_id),
 followed AS (SELECT following_id FROM public.follows WHERE follower_id=uid AND status='accepted'),
 posts AS (SELECT 'post'::text kind,p.id,p.created_at,'post:'||p.id::text key,NULL::uuid group_id,NULL::text crew_name,'[]'::jsonb crews FROM public.social_posts p WHERE p.status='live' AND public.can_see_social_post(p.id,uid) AND NOT public.safety_pair_blocked(p.user_id,uid) AND NOT EXISTS(SELECT 1 FROM public.hidden_posts h WHERE h.user_id=uid AND h.post_id=p.id) AND CASE WHEN _tab='following' THEN p.user_id=uid OR EXISTS(SELECT 1 FROM public.social_post_crews pc JOIN crews cr ON cr.group_id=pc.group_id WHERE pc.post_id=p.id) OR p.audience='everyone' AND p.user_id IN(SELECT following_id FROM followed) ELSE p.audience='everyone' AND NOT p.skip_discover AND p.user_id<>uid AND p.user_id NOT IN(SELECT user_id FROM peers) AND p.user_id NOT IN(SELECT following_id FROM followed) END),
 checks_raw AS (SELECT c.*,g.name crew_name, row_number() OVER(PARTITION BY c.user_id,COALESCE(c.photo_url,c.id::text),c.checkin_date ORDER BY (c.group_id IN(SELECT group_id FROM crews)) DESC,COALESCE((SELECT cr.members FROM crews cr WHERE cr.group_id=c.group_id),0) DESC,c.created_at DESC,c.id DESC) rn FROM public.check_ins c LEFT JOIN public.groups g ON g.id=c.group_id JOIN public.profiles p ON p.id=c.user_id WHERE (c.group_id IS NULL OR g.ended_at IS NULL) AND NOT public.safety_pair_blocked(c.user_id,uid) AND NOT EXISTS(SELECT 1 FROM public.hidden_posts h WHERE h.user_id=uid AND (h.post_id=c.id OR h.post_id IN(SELECT dp.id FROM public.daily_posts dp WHERE dp.group_id=c.group_id AND dp.user_id=c.user_id AND dp.local_date=c.checkin_date))) AND CASE WHEN _tab='following' THEN c.user_id=uid OR c.group_id IN(SELECT group_id FROM crews) OR c.user_id IN(SELECT following_id FROM followed) AND public.can_view_new_shared_checkin(c.id) ELSE c.user_id<>uid AND c.user_id NOT IN(SELECT user_id FROM peers) AND c.user_id NOT IN(SELECT following_id FROM followed) AND c.share_with_followers AND NOT p.is_private AND NOT COALESCE(p.birthday>(current_date-interval '18 years')::date,false) END),
 checks AS (SELECT 'checkin'::text kind,c.id,c.created_at,'checkin:'||c.id::text key,c.group_id,CASE WHEN c.group_id IN(SELECT group_id FROM crews) THEN c.crew_name END crew_name,
   COALESCE((SELECT jsonb_agg(jsonb_build_object('group_id',s.group_id,'name',s.name,'members',s.members,'kind',s.kind) ORDER BY s.members DESC,s.name) FROM (SELECT DISTINCT cr.group_id,cr.name,cr.members,cr.kind FROM checks_raw o JOIN crews cr ON cr.group_id=o.group_id WHERE o.user_id=c.user_id AND COALESCE(o.photo_url,o.id::text)=COALESCE(c.photo_url,c.id::text) AND o.checkin_date=c.checkin_date) s),'[]'::jsonb) crews
   FROM checks_raw c WHERE rn=1),
 page AS (SELECT * FROM (SELECT * FROM posts UNION ALL SELECT * FROM checks) all_items WHERE _before IS NULL OR (created_at,key)<((_before->>'at')::timestamptz,_before->>'key') ORDER BY created_at DESC,key DESC LIMIT 21)
 SELECT COALESCE(jsonb_agg(to_jsonb(page) ORDER BY created_at DESC,key DESC),'[]'::jsonb) INTO result FROM page;
 RETURN result;
END $function$;

CREATE OR REPLACE FUNCTION public.can_view_new_shared_checkin(_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
 SELECT public.is_new_version_user(auth.uid()) AND EXISTS(SELECT 1 FROM public.check_ins c JOIN public.profiles p ON p.id=c.user_id WHERE c.id=_id AND (c.group_id IS NULL OR public.crew_is_active(c.group_id)) AND NOT public.safety_pair_blocked(c.user_id,auth.uid()) AND c.share_with_followers AND (NOT p.is_private AND NOT COALESCE(p.birthday>(current_date-interval '18 years')::date,false) OR EXISTS(SELECT 1 FROM public.follows f WHERE f.follower_id=auth.uid() AND f.following_id=c.user_id AND f.status='accepted')));
$function$;