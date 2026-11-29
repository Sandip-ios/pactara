DROP POLICY "social comment likes visible" ON public.social_post_comment_likes;
DROP POLICY "social comment likes own insert" ON public.social_post_comment_likes;
CREATE POLICY "social comment likes visible" ON public.social_post_comment_likes FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.social_post_comments c WHERE c.id = comment_id) AND public.safety_visible(user_id));
CREATE POLICY "social comment likes own insert" ON public.social_post_comment_likes FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.social_post_comments c WHERE c.id = comment_id AND public.safety_visible(c.user_id)));
REVOKE ALL ON public.social_post_comment_likes FROM anon;