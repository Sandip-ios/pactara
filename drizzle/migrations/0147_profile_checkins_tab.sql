CREATE OR REPLACE FUNCTION public.get_profile_checkins(_target uuid, _before jsonb DEFAULT NULL, _limit int DEFAULT 30) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); lim int:=LEAST(GREATEST(COALESCE(_limit,30),1),60); result jsonb;
BEGIN
 IF uid IS NULL OR NOT public.is_new_version_user(uid) THEN RAISE EXCEPTION 'Not available' USING ERRCODE='42501'; END IF;
 IF _target<>uid AND public.safety_pair_blocked(_target,uid) THEN RETURN jsonb_build_object('items','[]'::jsonb,'months','[]'::jsonb,'sharedCrews','[]'::jsonb,'hasMore',false); END IF;
 WITH mine AS (SELECT gm.group_id FROM public.group_members gm WHERE gm.user_id=uid),
 vis AS (SELECT c.*, g.name crew_name, (c.group_id IN (SELECT group_id FROM mine)) shared,
   row_number() OVER (PARTITION BY COALESCE(c.photo_url,c.id::text),c.checkin_date ORDER BY (c.group_id IN (SELECT group_id FROM mine)) DESC,c.created_at DESC,c.id DESC) rn
  FROM public.check_ins c JOIN public.groups g ON g.id=c.group_id
  WHERE c.user_id=_target AND g.ended_at IS NULL
   AND NOT EXISTS(SELECT 1 FROM public.hidden_posts h WHERE h.user_id=uid AND (h.post_id=c.id OR h.post_id IN (SELECT dp.id FROM public.daily_posts dp WHERE dp.group_id=c.group_id AND dp.user_id=c.user_id AND dp.local_date=c.checkin_date)))
   AND (_target=uid OR c.group_id IN (SELECT group_id FROM mine)
     OR (EXISTS(SELECT 1 FROM public.follows f WHERE f.follower_id=uid AND f.following_id=_target AND f.status='accepted') AND public.can_view_new_shared_checkin(c.id)))),
 d AS (SELECT * FROM vis WHERE rn=1),
 pg AS (SELECT * FROM d WHERE _before IS NULL OR (d.created_at,d.id)<((_before->>'at')::timestamptz,(_before->>'id')::uuid) ORDER BY d.created_at DESC,d.id DESC LIMIT lim+1)
 SELECT jsonb_build_object(
  'items',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',p.id,'groupId',p.group_id,'photoUrl',p.photo_url,'note',p.note,'activity',p.activity,'createdAt',p.created_at,'localDate',p.checkin_date) ORDER BY p.created_at DESC,p.id DESC) FROM (SELECT * FROM pg ORDER BY pg.created_at DESC,pg.id DESC LIMIT lim) p),'[]'::jsonb),
  'hasMore',(SELECT count(*)>lim FROM pg),
  'months',COALESCE((SELECT jsonb_agg(jsonb_build_object('month',m.mon,'count',m.n) ORDER BY m.mon DESC) FROM (SELECT to_char(d.checkin_date,'YYYY-MM') AS mon,count(*) AS n FROM d GROUP BY 1) m),'[]'::jsonb),
  'sharedCrews',CASE WHEN _target=uid THEN '[]'::jsonb ELSE COALESCE((SELECT jsonb_agg(jsonb_build_object('id',s.group_id,'name',s.crew_name) ORDER BY s.crew_name) FROM (SELECT DISTINCT d.group_id,d.crew_name FROM d WHERE d.shared) s),'[]'::jsonb) END)
 INTO result;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION public.get_profile_checkins(uuid,jsonb,int) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.get_profile_checkins(uuid,jsonb,int) TO authenticated;