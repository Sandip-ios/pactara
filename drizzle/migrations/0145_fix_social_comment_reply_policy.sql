DROP POLICY "social post comment reply on same post" ON public.social_post_comments;
CREATE POLICY "social post comment reply on same post" ON public.social_post_comments AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (social_post_comments.parent_comment_id IS NULL OR EXISTS (
  SELECT 1 FROM public.social_post_comments p
  WHERE p.id = social_post_comments.parent_comment_id AND p.post_id = social_post_comments.post_id AND p.parent_comment_id IS NULL));