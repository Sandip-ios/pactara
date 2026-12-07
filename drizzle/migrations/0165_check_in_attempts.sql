ALTER TABLE public.check_ins ADD COLUMN IF NOT EXISTS attempt_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS check_ins_attempt_crew ON public.check_ins(user_id, group_id, attempt_id) WHERE attempt_id IS NOT NULL;

CREATE FUNCTION public.post_check_in_attempt(_attempt uuid, _groups uuid[], _date date, _note text, _photo text, _mood text, _activity text, _share boolean, _meal uuid)
RETURNS TABLE(check_in_id uuid, crew_id uuid, is_new boolean, counted boolean)
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); gid uuid; cid uuid; prior boolean; stamp timestamptz := clock_timestamp();
BEGIN
 IF uid IS NULL OR _attempt IS NULL OR cardinality(_groups) IS NULL OR cardinality(_groups) < 1 OR cardinality(_groups) > 20 THEN RAISE EXCEPTION 'Invalid check-in'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || _attempt::text, 0));
 FOREACH gid IN ARRAY _groups LOOP
  SELECT c.id INTO cid FROM public.check_ins c WHERE c.user_id = uid AND c.group_id = gid AND c.attempt_id = _attempt;
  IF cid IS NOT NULL THEN
   check_in_id := cid; crew_id := gid; is_new := false;
   counted := NOT EXISTS (SELECT 1 FROM public.check_ins c WHERE c.user_id = uid AND c.group_id = gid AND c.checkin_date = _date AND c.id <> cid AND c.created_at < (SELECT created_at FROM public.check_ins WHERE id = cid));
   RETURN NEXT; CONTINUE;
  END IF;
  prior := EXISTS (SELECT 1 FROM public.check_ins c WHERE c.user_id = uid AND c.group_id = gid AND c.checkin_date = _date);
  INSERT INTO public.check_ins (user_id, group_id, checkin_date, note, photo_url, mood, activity, share_with_followers, meal_id, attempt_id, created_at)
  VALUES (uid, gid, _date, left(_note,500), _photo, left(_mood,40), left(_activity,40), coalesce(_share,false), _meal, _attempt, stamp) RETURNING id INTO cid;
  INSERT INTO public.daily_posts (user_id, group_id, local_date, check_in_id, check_in_missed) VALUES (uid, gid, _date, cid, false)
  ON CONFLICT (user_id,group_id,local_date) DO UPDATE SET check_in_id = coalesce(public.daily_posts.check_in_id, EXCLUDED.check_in_id), check_in_missed = false;
  check_in_id := cid; crew_id := gid; is_new := true; counted := NOT prior; RETURN NEXT;
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.post_check_in_attempt(uuid,uuid[],date,text,text,text,text,boolean,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.post_check_in_attempt(uuid,uuid[],date,text,text,text,text,boolean,uuid) TO authenticated, service_role;