DROP POLICY IF EXISTS "social post comments delete" ON public.social_post_comments;
CREATE POLICY "social post comments delete" ON public.social_post_comments FOR DELETE TO authenticated
USING (user_id = auth.uid() OR EXISTS (SELECT 1 FROM public.social_posts p WHERE p.id = post_id AND p.user_id = auth.uid()));