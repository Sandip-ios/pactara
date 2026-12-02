DO $schedule$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net')
     AND EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    PERFORM cron.unschedule(jobid)
      FROM cron.job WHERE jobname = 'workout-match-announcement';
    PERFORM cron.schedule(
      'workout-match-announcement',
      '0 * * * *',
      $$SELECT public.dispatch_workout_match_announcement();$$
    );
  END IF;
END;
$schedule$;