CREATE OR REPLACE FUNCTION public.validate_content_report() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE author uuid; crew uuid; parent uuid;
BEGIN
 IF public.is_new_version_user(NEW.reporter_id) THEN
  IF NEW.target_type='post' THEN
   SELECT p.user_id,p.id INTO author,parent FROM public.social_posts p WHERE p.id=NEW.target_id;
  ELSIF NEW.target_type='comment' THEN
   SELECT c.user_id,c.post_id INTO author,parent FROM public.social_post_comments c WHERE c.id=NEW.target_id;
  END IF;
  IF parent IS NOT NULL THEN
   IF author<>NEW.reported_user_id OR NEW.group_id IS NOT NULL OR NOT public.can_see_social_post(parent,NEW.reporter_id) THEN RAISE EXCEPTION 'Invalid target'; END IF;
   RETURN NEW;
  END IF;
 END IF;
 IF NEW.target_type='user' THEN IF NEW.target_id IS NOT NULL THEN RAISE EXCEPTION 'Invalid target'; END IF;
 ELSIF NEW.target_type='comment' THEN SELECT c.user_id,p.group_id INTO author,crew FROM post_comments c JOIN daily_posts p ON p.id=c.post_id WHERE c.id=NEW.target_id;
 ELSE SELECT user_id,group_id INTO author,crew FROM check_ins WHERE id=NEW.target_id; IF author IS NULL THEN SELECT user_id,group_id INTO author,crew FROM daily_thoughts WHERE id=NEW.target_id; END IF; IF author IS NULL THEN SELECT user_id,group_id INTO author,crew FROM daily_posts WHERE id=NEW.target_id; END IF;
 END IF;
 IF NEW.target_type<>'user' AND (author IS NULL OR author<>NEW.reported_user_id OR crew IS DISTINCT FROM NEW.group_id) THEN RAISE EXCEPTION 'Invalid target'; END IF;
 RETURN NEW;
END $$;