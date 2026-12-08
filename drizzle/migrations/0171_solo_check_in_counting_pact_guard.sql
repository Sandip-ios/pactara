CREATE OR REPLACE FUNCTION public.post_solo_check_in_attempt(_attempt uuid, _date date, _note text, _photo text, _mood text, _activity text, _share boolean, _meal uuid)
RETURNS TABLE(check_in_id uuid, is_new boolean, counted boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE uid uuid := auth.uid(); cid uuid; prior boolean; stamp timestamptz := clock_timestamp(); tz text; today date;
BEGIN
 IF uid IS NULL OR _attempt IS NULL OR _date IS NULL THEN RAISE EXCEPTION 'Invalid check-in'; END IF;
 SELECT coalesce(nullif(p.timezone,''),'UTC') INTO tz FROM public.profiles p WHERE p.id=uid;
 tz := coalesce(tz,'UTC');
 today := (stamp AT TIME ZONE tz)::date;
 IF EXISTS (SELECT 1 FROM public.group_members gm JOIN public.groups g ON g.id = gm.group_id WHERE gm.user_id = uid AND g.ended_at IS NULL AND today <= coalesce(g.start_date,(g.created_at AT TIME ZONE tz)::date) + greatest(1,coalesce(g.duration_days,30)) - 1) THEN RAISE EXCEPTION 'Pick a crew to check in to'; END IF;
 IF _meal IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.meals m WHERE m.id = _meal AND m.user_id = uid) THEN RAISE EXCEPTION 'Invalid meal'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text || _attempt::text, 0));
 SELECT c.id INTO cid FROM public.check_ins c WHERE c.user_id = uid AND c.group_id IS NULL AND c.attempt_id = _attempt;
 IF cid IS NOT NULL THEN
  check_in_id := cid; is_new := false;
  counted := NOT EXISTS (SELECT 1 FROM public.check_ins c WHERE c.user_id = uid AND c.group_id IS NULL AND c.checkin_date = _date AND c.id <> cid AND c.created_at < (SELECT created_at FROM public.check_ins WHERE id = cid));
  RETURN NEXT; RETURN;
 END IF;
 prior := EXISTS (SELECT 1 FROM public.check_ins c WHERE c.user_id = uid AND c.group_id IS NULL AND c.checkin_date = _date);
 INSERT INTO public.check_ins (user_id, group_id, checkin_date, note, photo_url, mood, activity, share_with_followers, meal_id, attempt_id, created_at)
 VALUES (uid, NULL, _date, left(_note,500), _photo, left(_mood,40), left(_activity,40), coalesce(_share,false), _meal, _attempt, stamp) RETURNING id INTO cid;
 INSERT INTO public.daily_posts (user_id, group_id, local_date, check_in_id, check_in_missed) VALUES (uid, NULL, _date, cid, false)
 ON CONFLICT (user_id, local_date) WHERE group_id IS NULL DO UPDATE SET check_in_id = coalesce(public.daily_posts.check_in_id, EXCLUDED.check_in_id), check_in_missed = false;
 check_in_id := cid; is_new := true; counted := NOT prior; RETURN NEXT;
END $$;
REVOKE ALL ON FUNCTION public.post_solo_check_in_attempt(uuid,date,text,text,text,text,boolean,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.post_solo_check_in_attempt(uuid,date,text,text,text,text,boolean,uuid) TO authenticated, service_role;