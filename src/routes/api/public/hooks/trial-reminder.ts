import { createFileRoute } from "@tanstack/react-router";
import { TRIAL_REMINDER_WINDOW_MS, isTrialReminderDue, trialReminderCopy, type TrialRow } from "@/lib/trial-reminder";

/**
 * Hourly cron: two days before a free trial ends, send one push.
 * Only trials still running with auto-renew on; each trial is claimed
 * (trial_reminder_sent_at) before sending, so repeat runs never send twice.
 */
export const Route = createFileRoute("/api/public/hooks/trial-reminder")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apikey = request.headers.get("apikey");
        if (!apikey || apikey !== process.env.SUPABASE_PUBLISHABLE_KEY) {
          return Response.json({ error: "unauthorized" }, { status: 401 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const now = new Date();
        const { data, error } = await supabaseAdmin
          .from("subscriptions")
          .select("user_id, is_active, period_type, trial_ends_at, auto_renew_off_at, trial_reminder_sent_at")
          .eq("period_type", "TRIAL")
          .is("trial_reminder_sent_at", null)
          .is("auto_renew_off_at", null)
          .gt("trial_ends_at", now.toISOString())
          .lte("trial_ends_at", new Date(now.getTime() + TRIAL_REMINDER_WINDOW_MS).toISOString());
        if (error) return Response.json({ error: error.message }, { status: 500 });

        const due = ((data ?? []) as TrialRow[]).filter((row) => isTrialReminderDue(row, now));
        if (due.length === 0) return Response.json({ ok: true, sent: 0 });

        const ids = due.map((r) => r.user_id);
        const [{ data: prefs }, { data: profiles }] = await Promise.all([
          supabaseAdmin.from("notification_preferences").select("user_id, push_enabled").in("user_id", ids),
          supabaseAdmin.from("profiles").select("id, timezone").in("id", ids),
        ]);
        const pushOff = new Set((prefs ?? []).filter((p) => p.push_enabled === false).map((p) => p.user_id));
        const zones = new Map((profiles ?? []).map((p) => [p.id, p.timezone as string | null]));
        const { pushToUsers } = await import("@/lib/notify.server");

        let sent = 0;
        for (const row of due) {
          // Claim first: only one run gets this trial.
          const { data: claimed } = await supabaseAdmin
            .from("subscriptions")
            .update({ trial_reminder_sent_at: now.toISOString() })
            .eq("user_id", row.user_id)
            .eq("trial_ends_at", row.trial_ends_at!)
            .is("trial_reminder_sent_at", null)
            .select("user_id");
          if (!claimed?.length || pushOff.has(row.user_id)) continue;
          const copy = trialReminderCopy(row.trial_ends_at!, zones.get(row.user_id));
          await pushToUsers([row.user_id], { ...copy, url: "/home", newUrl: "/home" });
          sent++;
        }
        return Response.json({ ok: true, due: due.length, sent });
      },
    },
  },
});
