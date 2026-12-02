import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { announcementActive, announcementDeliveryAllowed, runAnnouncement, WORKOUT_MATCH_ANNOUNCEMENT } from '@/lib/announcements';

export const Route = createFileRoute('/api/public/hooks/workout-match-announcement')({
  server: { handlers: {
    POST: async ({ request }) => {
      // This guard runs before loading any delivery code or accessing the database.
      if (!announcementDeliveryAllowed(request.url, import.meta.env.DEV,
        process.env['LOVABLE_DRAFT_ID'] || process.env['__LOVABLE_DRAFT_ID'], process.env['SUPABASE_URL'])) {
        return Response.json({ error: 'delivery disabled outside published app' }, { status: 403 });
      }
      const token = z.string().uuid().safeParse(request.headers.get('x-announcement-ticket'));
      if (!token.success) return Response.json({ error: 'unauthorized' }, { status: 401 });
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const auth = await supabaseAdmin.rpc('consume_announcement_ticket', { _token: token.data });
      if (auth.error || auth.data !== true) return Response.json({ error: 'unauthorized' }, { status: 401 });
      const now = new Date();
      if (!announcementActive(now)) {
        if (now.getTime() >= Date.parse(WORKOUT_MATCH_ANNOUNCEMENT.endsAt)) {
          const stopped = await supabaseAdmin.rpc('stop_workout_match_announcement');
          if (stopped.error) console.error('[workout-match-announcement] schedule stop failed', stopped.error.message);
        }
        console.info('[workout-match-announcement]', { eligible: 0, claimed: 0, delivered: 0, failed: 0, inactive: true });
        return Response.json({ ok: true, eligible: 0, claimed: 0, delivered: 0, failed: 0 });
      }
      try {
        const { announcementDeps } = await import('@/lib/announcements.server');
        const { pushToUsers } = await import('@/lib/notify.server');
        const counts = await runAnnouncement(announcementDeps(supabaseAdmin, async (userId, message) => {
          const result = await pushToUsers([userId], message);
          return result.webSent + result.fcmSent;
        }), now, () => new Date());
        console.info('[workout-match-announcement]', counts);
        return Response.json({ ok: true, ...counts });
      } catch (error) {
        console.error('[workout-match-announcement] run failed', error instanceof Error ? error.message : 'unknown');
        return Response.json({ error: 'announcement run failed' }, { status: 500 });
      }
    },
  } },
});