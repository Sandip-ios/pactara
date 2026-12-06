DO $schedule$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron')
     AND EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_net')
     AND EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'cron') THEN
    PERFORM cron.unschedule(jobid)
      FROM cron.job WHERE jobname = 'daily-workout-push';
    PERFORM cron.schedule(
      'daily-workout-push',
      '0 * * * *',
      $$
      SELECT net.http_post(
        url := 'https://pactara.lovable.app/api/public/hooks/daily-workout',
        headers := '{"Content-Type": "application/json", "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Impib3lrZ2ltZWdla2pmcGNyeHZtIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODIxNjA5NTQsImV4cCI6MjA5NzczNjk1NH0.6CvMepalQJ3pAM7NF-_VK_1cIwtsSU0Ia2afWo6rulo"}'::jsonb,
        body := '{}'::jsonb
      );
      $$
    );
  END IF;
END;
$schedule$;