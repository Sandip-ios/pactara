CREATE OR REPLACE FUNCTION public.can_view_solo_daily_post(_post uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.daily_posts dp
  WHERE dp.id = _post AND dp.group_id IS NULL
    AND NOT public.safety_pair_blocked(dp.user_id, auth.uid())
    AND (dp.user_id = auth.uid()
      OR (
        EXISTS (SELECT 1 FROM public.follows f WHERE f.follower_id = auth.uid() AND f.following_id = dp.user_id AND f.status = 'accepted')
        AND EXISTS (SELECT 1 FROM public.check_ins c WHERE c.user_id = dp.user_id AND c.group_id IS NULL AND c.checkin_date = dp.local_date AND public.can_view_new_shared_checkin(c.id))
      )
      OR (
        -- Same rule as get_new_home_refs, tab 'for-you', for check-ins.
        public.is_new_version_user(auth.uid())
        AND NOT EXISTS (
          SELECT 1 FROM public.group_members me JOIN public.groups g ON g.id = me.group_id AND g.ended_at IS NULL
          JOIN public.group_members them ON them.group_id = me.group_id
          WHERE me.user_id = auth.uid() AND them.user_id = dp.user_id)
        AND NOT EXISTS (SELECT 1 FROM public.follows f WHERE f.follower_id = auth.uid() AND f.following_id = dp.user_id AND f.status = 'accepted')
        AND EXISTS (
          SELECT 1 FROM public.check_ins c JOIN public.profiles p ON p.id = c.user_id
          WHERE c.user_id = dp.user_id AND c.group_id IS NULL AND c.checkin_date = dp.local_date
            AND c.share_with_followers AND NOT p.is_private
            AND NOT COALESCE(p.birthday > (current_date - interval '18 years')::date, false))
      ))
 )
$$;
REVOKE ALL ON FUNCTION public.can_view_solo_daily_post(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_solo_daily_post(uuid) TO authenticated, service_role;