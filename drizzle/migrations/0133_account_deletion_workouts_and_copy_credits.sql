ALTER TABLE public.workouts ADD CONSTRAINT workouts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
ALTER TABLE public.workout_set_logs ADD CONSTRAINT workout_set_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
ALTER TABLE public.shared_workouts ADD CONSTRAINT shared_workouts_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
ALTER TABLE public.shared_plans ADD CONSTRAINT shared_plans_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE NOT VALID;
ALTER TABLE public.workouts ADD CONSTRAINT workouts_source_user_id_fkey FOREIGN KEY (source_user_id) REFERENCES auth.users(id) ON DELETE SET NULL NOT VALID;
ALTER TABLE public.group_messages DROP CONSTRAINT group_messages_shared_workout_code_fkey;
ALTER TABLE public.group_messages ADD CONSTRAINT group_messages_shared_workout_code_fkey FOREIGN KEY (shared_workout_code) REFERENCES public.shared_workouts(code) ON DELETE SET NULL NOT VALID;

-- A meal copy whose author link is cleared (author deleted) also drops the stored author name.
CREATE FUNCTION public.clear_meal_copy_credit() RETURNS trigger LANGUAGE plpgsql SET search_path=public AS $$
BEGIN
  IF OLD.source_user_id IS NOT NULL AND NEW.source_user_id IS NULL THEN
    NEW.source_name := NULL;
    NEW.snapshot := NEW.snapshot - 'fromName';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER meals_clear_copy_credit BEFORE UPDATE OF source_user_id ON public.meals FOR EACH ROW EXECUTE FUNCTION public.clear_meal_copy_credit();

-- Copied JSON credits carry only a name, so a deleted profile's name is removed from other members' copies.
CREATE FUNCTION public.clear_deleted_author_names() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE n text := nullif(trim(coalesce(OLD.name,'')),'');
BEGIN
  UPDATE public.meals SET source_name=NULL, snapshot=snapshot-'fromName'
    WHERE user_id<>OLD.id AND (source_user_id=OLD.id OR (n IS NOT NULL AND (trim(coalesce(source_name,''))=n OR trim(coalesce(snapshot->>'fromName',''))=n)));
  IF n IS NOT NULL THEN
    UPDATE public.meal_attachments SET snapshot=snapshot-'fromName' WHERE owner_id<>OLD.id AND trim(coalesce(snapshot->>'fromName',''))=n;
    UPDATE public.social_posts SET meal=meal-'fromName' WHERE user_id<>OLD.id AND meal IS NOT NULL AND trim(coalesce(meal->>'fromName',''))=n;
  END IF;
  RETURN OLD;
END $$;
REVOKE ALL ON FUNCTION public.clear_deleted_author_names() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER profiles_clear_deleted_author_names BEFORE DELETE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.clear_deleted_author_names();