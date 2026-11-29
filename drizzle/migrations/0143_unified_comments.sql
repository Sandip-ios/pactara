ALTER TABLE public.social_post_comments
  ADD COLUMN media_url text,
  ADD COLUMN media_type text,
  ADD COLUMN parent_comment_id uuid REFERENCES public.social_post_comments(id) ON DELETE CASCADE;
ALTER TABLE public.social_post_comments ALTER COLUMN body SET DEFAULT '';
ALTER TABLE public.social_post_comments DROP CONSTRAINT social_post_comments_body_check;
ALTER TABLE public.social_post_comments ADD CONSTRAINT social_post_comments_body_check
  CHECK (char_length(body) <= 1000 AND (char_length(btrim(body)) >= 1 OR media_url IS NOT NULL));
ALTER TABLE public.social_post_comments ADD CONSTRAINT social_post_comments_media_check
  CHECK (media_url IS NULL OR media_url LIKE 'https://%' OR media_url LIKE (user_id::text || '/comment-%'));
CREATE INDEX social_post_comments_parent_idx ON public.social_post_comments (parent_comment_id) WHERE parent_comment_id IS NOT NULL;

CREATE POLICY "social post comment reply on same post" ON public.social_post_comments AS RESTRICTIVE FOR INSERT TO authenticated
WITH CHECK (parent_comment_id IS NULL OR EXISTS (
  SELECT 1 FROM public.social_post_comments p
  WHERE p.id = parent_comment_id AND p.post_id = social_post_comments.post_id AND p.parent_comment_id IS NULL));

CREATE TABLE public.social_post_comment_likes (
  comment_id uuid NOT NULL REFERENCES public.social_post_comments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (comment_id, user_id)
);
GRANT SELECT, INSERT, DELETE ON public.social_post_comment_likes TO authenticated;
GRANT ALL ON public.social_post_comment_likes TO service_role;
ALTER TABLE public.social_post_comment_likes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "social comment likes visible" ON public.social_post_comment_likes FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.social_post_comments c WHERE c.id = comment_id) AND NOT public.safety_pair_blocked(user_id, auth.uid()));
CREATE POLICY "social comment likes own insert" ON public.social_post_comment_likes FOR INSERT TO authenticated
WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.social_post_comments c WHERE c.id = comment_id AND NOT public.safety_pair_blocked(c.user_id, auth.uid())));
CREATE POLICY "social comment likes own delete" ON public.social_post_comment_likes FOR DELETE TO authenticated
USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete their own comments" ON public.post_comments;
CREATE POLICY "Author or check-in owner can delete comments" ON public.post_comments FOR DELETE TO authenticated
USING (auth.uid() = user_id OR EXISTS (SELECT 1 FROM public.daily_posts d WHERE d.id = post_id AND d.user_id = auth.uid()));