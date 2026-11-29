DROP POLICY IF EXISTS "social post comments delete" ON public.social_post_comments;
CREATE POLICY "social post comments delete" ON public.social_post_comments FOR DELETE TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.report_new_feed_comment(_id uuid,_reason text,_details text,_block boolean) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid uuid:=auth.uid(); author uuid;
BEGIN
 IF uid IS NULL OR NOT public.is_new_version_user(uid) THEN RAISE EXCEPTION 'Not available' USING ERRCODE='42501'; END IF;
 SELECT c.user_id INTO author FROM public.social_post_comments c WHERE c.id=_id AND public.can_see_social_post(c.post_id,uid);
 IF author IS NULL OR author=uid THEN RAISE EXCEPTION 'Invalid target' USING ERRCODE='42501'; END IF;
 INSERT INTO public.content_reports(reporter_id,reported_user_id,target_type,target_id,group_id,reason,details) VALUES(uid,author,'comment',_id,NULL,_reason,_details);
 IF _block THEN INSERT INTO public.user_blocks(blocker_id,blocked_id) VALUES(uid,author) ON CONFLICT DO NOTHING; END IF;
END $$;
REVOKE ALL ON FUNCTION public.report_new_feed_comment(uuid,text,text,boolean) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.report_new_feed_comment(uuid,text,text,boolean) TO authenticated;