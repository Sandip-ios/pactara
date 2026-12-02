CREATE FUNCTION public.dispatch_workout_match_announcement() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE ticket uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM cron.job WHERE jobname='workout-match-announcement' AND active) THEN RETURN; END IF;
 DELETE FROM public.announcement_hook_tickets WHERE expires_at <= now();
 INSERT INTO public.announcement_hook_tickets DEFAULT VALUES RETURNING token INTO ticket;
 PERFORM net.http_post(
  url := 'https://pactara.lovable.app/api/public/hooks/workout-match-announcement',
  headers := jsonb_build_object('Content-Type','application/json','x-announcement-ticket',ticket::text),
  body := '{}'::jsonb, timeout_milliseconds := 120000
 );
END;
$$;
REVOKE ALL ON FUNCTION public.dispatch_workout_match_announcement() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.dispatch_workout_match_announcement() TO service_role;
CREATE FUNCTION public.stop_workout_match_announcement() RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE job bigint;
BEGIN
 SELECT jobid INTO job FROM cron.job WHERE jobname='workout-match-announcement';
 IF job IS NOT NULL THEN PERFORM cron.unschedule(job); END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.stop_workout_match_announcement() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.stop_workout_match_announcement() TO service_role;