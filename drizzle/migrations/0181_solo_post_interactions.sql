CREATE OR REPLACE FUNCTION public.can_view_solo_daily_post(_post uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.daily_posts dp
  WHERE dp.id = _post AND dp.group_id IS NULL
    AND NOT public.safety_pair_blocked(dp.user_id, auth.uid())
    AND (dp.user_id = auth.uid() OR (
      EXISTS (SELECT 1 FROM public.follows f WHERE f.follower_id = auth.uid() AND f.following_id = dp.user_id AND f.status = 'accepted')
      AND EXISTS (SELECT 1 FROM public.check_ins c WHERE c.user_id = dp.user_id AND c.group_id IS NULL AND c.checkin_date = dp.local_date AND public.can_view_new_shared_checkin(c.id))
    ))
 )
$$;
REVOKE ALL ON FUNCTION public.can_view_solo_daily_post(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_solo_daily_post(uuid) TO authenticated, service_role;

DROP POLICY IF EXISTS "Followers view shared solo daily posts" ON public.daily_posts;
CREATE POLICY "Followers view shared solo daily posts" ON public.daily_posts FOR SELECT TO authenticated
 USING (group_id IS NULL AND public.can_view_solo_daily_post(id));

DROP POLICY IF EXISTS "Ended crew posts preserve own history" ON public.daily_posts;
CREATE POLICY "Ended crew posts preserve own history" ON public.daily_posts AS RESTRICTIVE FOR SELECT TO authenticated
 USING (group_id IS NULL OR public.crew_is_active(group_id) OR user_id = auth.uid());

DROP POLICY IF EXISTS "Solo post viewers can view comments" ON public.post_comments;
CREATE POLICY "Solo post viewers can view comments" ON public.post_comments FOR SELECT TO authenticated
 USING (public.can_view_solo_daily_post(post_id));
DROP POLICY IF EXISTS "Solo post viewers can add comments" ON public.post_comments;
CREATE POLICY "Solo post viewers can add comments" ON public.post_comments FOR INSERT TO authenticated
 WITH CHECK (auth.uid() = user_id AND public.can_view_solo_daily_post(post_id));

DROP POLICY IF EXISTS "Solo post viewers can view reactions" ON public.post_reactions;
CREATE POLICY "Solo post viewers can view reactions" ON public.post_reactions FOR SELECT TO authenticated
 USING (public.can_view_solo_daily_post(post_id));
DROP POLICY IF EXISTS "Solo post viewers can add reactions" ON public.post_reactions;
CREATE POLICY "Solo post viewers can add reactions" ON public.post_reactions FOR INSERT TO authenticated
 WITH CHECK (auth.uid() = user_id AND public.can_view_solo_daily_post(post_id));

DROP POLICY IF EXISTS "Solo post viewers can view comment likes" ON public.comment_likes;
CREATE POLICY "Solo post viewers can view comment likes" ON public.comment_likes FOR SELECT TO authenticated
 USING (public.can_view_solo_daily_post((SELECT pc.post_id FROM public.post_comments pc WHERE pc.id = comment_likes.comment_id)));
DROP POLICY IF EXISTS "Solo post viewers can like comments" ON public.comment_likes;
CREATE POLICY "Solo post viewers can like comments" ON public.comment_likes FOR INSERT TO authenticated
 WITH CHECK (auth.uid() = user_id AND public.can_view_solo_daily_post((SELECT pc.post_id FROM public.post_comments pc WHERE pc.id = comment_likes.comment_id)));

DROP POLICY IF EXISTS "Report comment on visible solo post" ON public.content_reports;
CREATE POLICY "Report comment on visible solo post" ON public.content_reports FOR INSERT TO authenticated
 WITH CHECK (reporter_id = auth.uid() AND reporter_id <> reported_user_id AND target_type = 'comment' AND group_id IS NULL
   AND status = 'open' AND reviewed_at IS NULL
   AND public.can_view_solo_daily_post((SELECT pc.post_id FROM public.post_comments pc WHERE pc.id = content_reports.target_id)));

CREATE OR REPLACE FUNCTION public.check_in_belongs_to_post(_post uuid, _check_in uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT _check_in IS NULL OR EXISTS (
    SELECT 1 FROM public.daily_posts p JOIN public.check_ins c ON c.user_id = p.user_id AND c.group_id IS NOT DISTINCT FROM p.group_id
    WHERE p.id = _post AND c.id = _check_in)
$$;

CREATE OR REPLACE FUNCTION public.can_use_home_checkin(_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT public.is_new_version_user(auth.uid()) AND EXISTS(SELECT 1 FROM public.check_ins c WHERE c.id=_id AND (c.group_id IS NULL OR public.crew_is_active(c.group_id)) AND NOT public.safety_pair_blocked(auth.uid(),c.user_id) AND (c.user_id=auth.uid() OR EXISTS(SELECT 1 FROM public.group_members gm WHERE gm.user_id=auth.uid() AND gm.group_id=c.group_id) OR public.can_view_new_shared_checkin(c.id)) AND NOT EXISTS(SELECT 1 FROM public.hidden_posts h WHERE h.user_id=auth.uid() AND (h.post_id=c.id OR h.post_id IN(SELECT dp.id FROM public.daily_posts dp WHERE dp.user_id=c.user_id AND dp.group_id IS NOT DISTINCT FROM c.group_id AND dp.local_date=c.checkin_date))));
$$;