-- New meal snapshots in posts and check-ins carry the credited author's id, so deletion matches by id.
CREATE OR REPLACE FUNCTION public.snapshot_checkin_meal() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE m public.meals; BEGIN IF NEW.meal_id IS NULL THEN RETURN NEW; END IF; IF NOT public.is_new_version_user(NEW.user_id) THEN RAISE EXCEPTION 'Not available'; END IF; SELECT * INTO m FROM public.meals WHERE id=NEW.meal_id AND user_id=NEW.user_id; IF NOT FOUND THEN RAISE EXCEPTION 'Meal unavailable'; END IF; INSERT INTO public.meal_attachments(kind,content_id,owner_id,snapshot) VALUES('checkin',NEW.id,NEW.user_id,m.snapshot||jsonb_build_object('mealId',m.id,'fromName',m.source_name,'fromUserId',m.source_user_id)); RETURN NEW; END $$;

CREATE OR REPLACE FUNCTION public.create_library_meal_post(_meal_id uuid,_caption text,_audience text,_group_ids uuid[],_items jsonb,_workout jsonb,_workout_session_id uuid,_workout_id uuid,_credit_user_id uuid,_comments_on boolean,_tags uuid[],_skip_discover boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$ DECLARE m public.meals; p uuid; BEGIN SELECT * INTO m FROM public.meals WHERE id=_meal_id AND user_id=auth.uid(); IF NOT FOUND OR NOT public.is_new_version_user(auth.uid()) THEN RAISE EXCEPTION 'Meal unavailable'; END IF; p:=public.create_library_post_v2(_caption,_audience,_group_ids,_items,_workout,_workout_session_id,_workout_id,_credit_user_id,_comments_on,_tags,_skip_discover); INSERT INTO public.meal_attachments(kind,content_id,owner_id,snapshot) VALUES('post',p,auth.uid(),m.snapshot||jsonb_build_object('mealId',m.id,'fromName',m.source_name,'fromUserId',m.source_user_id)); UPDATE public.social_posts SET meal=public.meal_without_numbers(m.snapshot||jsonb_build_object('mealId',m.id,'fromName',m.source_name,'fromUserId',m.source_user_id)) WHERE id=p; RETURN p; END $$;

-- Backfill the id on existing snapshots from the meal they were taken from (an id link, never a name match).
UPDATE public.meal_attachments a SET snapshot = a.snapshot || jsonb_build_object('fromUserId', m.source_user_id)
  FROM public.meals m
  WHERE m.id::text = a.snapshot->>'mealId' AND m.user_id = a.owner_id AND m.source_user_id IS NOT NULL
    AND nullif(a.snapshot->>'fromName','') IS NOT NULL AND a.snapshot->>'fromUserId' IS NULL;
UPDATE public.social_posts s SET meal = s.meal || jsonb_build_object('fromUserId', a.snapshot->>'fromUserId')
  FROM public.meal_attachments a
  WHERE a.kind='post' AND a.content_id = s.id AND s.meal IS NOT NULL AND s.meal->>'fromUserId' IS NULL
    AND a.snapshot->>'fromUserId' IS NOT NULL AND s.meal->>'fromName' IS NOT DISTINCT FROM a.snapshot->>'fromName';

-- A cleared author link drops that author's stored name; a snapshot name goes only when its id matches.
CREATE OR REPLACE FUNCTION public.clear_meal_copy_credit() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF OLD.source_user_id IS NOT NULL AND NEW.source_user_id IS NULL THEN
    NEW.source_name := NULL;
    IF NEW.snapshot->>'fromUserId' = OLD.source_user_id::text THEN
      NEW.snapshot := NEW.snapshot - 'fromName' - 'fromUserId';
    END IF;
  END IF;
  RETURN NEW;
END $$;

-- Replace the name-matching deletion trigger with an id-only one that runs before any cascade.
DROP TRIGGER IF EXISTS profiles_clear_deleted_author_names ON public.profiles;
DROP FUNCTION IF EXISTS public.clear_deleted_author_names();

CREATE FUNCTION public.clear_deleted_author_credits() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE uid text := OLD.id::text;
BEGIN
  UPDATE public.meals SET source_user_id = NULL, source_name = NULL, source_meal_id = NULL
    WHERE user_id <> OLD.id AND (source_user_id = OLD.id
      OR source_meal_id IN (SELECT id FROM public.meals WHERE user_id = OLD.id));
  UPDATE public.meals SET snapshot = snapshot - 'fromName' - 'fromUserId'
    WHERE user_id <> OLD.id AND snapshot->>'fromUserId' = uid;
  UPDATE public.meal_attachments SET snapshot = snapshot - 'fromName' - 'fromUserId'
    WHERE owner_id <> OLD.id AND snapshot->>'fromUserId' = uid;
  UPDATE public.social_posts SET meal = meal - 'fromName' - 'fromUserId'
    WHERE user_id <> OLD.id AND meal IS NOT NULL AND meal->>'fromUserId' = uid;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.clear_deleted_author_credits() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER clear_deleted_author_credits BEFORE DELETE ON auth.users FOR EACH ROW EXECUTE FUNCTION public.clear_deleted_author_credits();