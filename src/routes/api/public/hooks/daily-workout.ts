import { createFileRoute } from "@tanstack/react-router";
import { localHourFor } from "@/lib/daily-posts.functions";
import { localDateIn } from "@/lib/streak-rules";
import { loadRiskInputs } from "@/lib/streak-risk-inputs.server";
import {
  DAILY_WORKOUT_LINK,
  DAILY_WORKOUT_PUSH_HOUR,
  buildDailyWorkout,
  dailyWorkoutPushCopy,
  dailyWorkoutSeed,
  pickDailyFocus,
  shouldSendDailyWorkoutPush,
} from "@/lib/daily-workout";

/**
 * Hourly cron: at 7 AM local, one "your workout today" push per new-version
 * member (claimed in daily_workout_push_sends, never the evening slot).
 * Skips members who already checked in, logged a workout, rest today, or
 * turned push / Daily workout off. Plan members get today's plan day; members
 * with a training split get the split's part, and nothing on its rest days.
 */
export const Route = createFileRoute("/api/public/hooks/daily-workout")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const apikey = request.headers.get("apikey");
        if (!apikey || apikey !== process.env.SUPABASE_PUBLISHABLE_KEY) {
          return Response.json({ error: "unauthorized" }, { status: 401 });
        }
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { loadDailyInputs, loadMatchLibrary } = await import("@/lib/daily-workout.server");
        const { pushToUsers } = await import("@/lib/notify.server");
        const now = new Date();

        const { data: profiles, error } = await supabaseAdmin
          .from("profiles")
          .select("id, timezone")
          .eq("new_version_enabled", true)
          .eq("app_version", "new");
        if (error) return Response.json({ error: error.message }, { status: 500 });
        const due = (profiles ?? []).filter((p) => localHourFor(p.timezone || "UTC", now) === DAILY_WORKOUT_PUSH_HOUR);
        if (!due.length) return Response.json({ ok: true, sent: 0 });
        const ids = due.map((p) => p.id);

        const [prefsRes, risk, plansRes] = await Promise.all([
          supabaseAdmin.from("notification_preferences").select("user_id, push_enabled, daily_workout_enabled").in("user_id", ids),
          loadRiskInputs(supabaseAdmin, ids, now, 2),
          supabaseAdmin.from("user_plans").select("user_id, plan_id, current_week, next_day").eq("status", "active").in("user_id", ids),
        ]);
        const prefs = new Map((prefsRes.data ?? []).map((r) => [r.user_id, r]));
        const plans = new Map((plansRes.data ?? []).map((r) => [r.user_id, r]));
        let library: Awaited<ReturnType<typeof loadMatchLibrary>> | null = null;

        let sent = 0;
        for (const p of due) {
          try {
            const tz = p.timezone || "UTC";
            const today = localDateIn(tz, now);
            const pref = prefs.get(p.id);
            const groups = risk.get(p.id) ?? [];
            const { count } = await supabaseAdmin.from("workout_set_logs").select("id", { count: "exact", head: true }).eq("user_id", p.id).eq("local_date", today);
            // A "Just me" check-in (no crew) counts as checked in too.
            const { count: soloToday } = groups.length ? { count: 0 } : await supabaseAdmin.from("check_ins").select("id", { count: "exact", head: true }).eq("user_id", p.id).is("group_id", null).eq("checkin_date", today);
            const ok = shouldSendDailyWorkoutPush({
              localHour: localHourFor(tz, now),
              pushEnabled: pref?.push_enabled !== false,
              settingEnabled: pref?.daily_workout_enabled !== false,
              checkedInToday: groups.some((g) => g.checkIns.has(today)) || (soloToday ?? 0) > 0,
              loggedToday: (count ?? 0) > 0,
              restToday: groups.some((g) => g.rests.has(today)),
            });
            if (!ok) continue;

            let copy: { title: string; body: string } | null = null;
            const plan = plans.get(p.id);
            if (plan) {
              const [{ data: planRow }, { data: days }] = await Promise.all([
                supabaseAdmin.from("plans").select("name, minutes").eq("id", plan.plan_id).maybeSingle(),
                supabaseAdmin.from("plan_days").select("title, minutes, week_number").eq("plan_id", plan.plan_id).eq("day_number", plan.next_day),
              ]);
              const day = (days ?? []).find((d) => d.week_number === plan.current_week) ?? (days ?? []).find((d) => d.week_number === null);
              if (planRow && day) copy = dailyWorkoutPushCopy({ kind: "plan", plan: planRow.name, day: day.title, minutes: day.minutes ?? planRow.minutes });
            } else {
              library ??= await loadMatchLibrary(supabaseAdmin);
              const inputs = await loadDailyInputs(supabaseAdmin, p.id, today);
              const seed = dailyWorkoutSeed(p.id, today);
              const pick = pickDailyFocus({ setup: inputs.setup, recent: inputs.recent, localDate: today, seed, override: inputs.override, split: inputs.split });
              // A rest day of their training split: nothing to train, so no push.
              if (pick.source === "split-rest") continue;
              const daily = buildDailyWorkout({ setup: inputs.setup, focus: pick.focus, library, localDate: today, seed, split: pick.source === "split" ? pick.split : null });
              if (daily) copy = dailyWorkoutPushCopy({ kind: "match", name: daily.workout.name, minutes: daily.workout.minutes, equipment: daily.equipment });
            }
            if (!copy) continue;

            const { data: claimed, error: claimErr } = await supabaseAdmin.rpc("claim_daily_workout_push", { _user_id: p.id, _local_date: today });
            if (claimErr || claimed !== true) continue;
            const res = await pushToUsers([p.id], { ...copy, url: DAILY_WORKOUT_LINK, newUrl: DAILY_WORKOUT_LINK }).catch(() => ({ webSent: 0, fcmSent: 0 }));
            const delivered = res.webSent + res.fcmSent;
            sent += delivered;
            await supabaseAdmin.from("daily_workout_push_sends").update({ status: delivered > 0 ? "sent" : "failed", updated_at: new Date().toISOString() }).eq("user_id", p.id).eq("local_date", today);
          } catch (err) {
            console.warn("[daily-workout] send failed", err);
          }
        }
        return Response.json({ ok: true, sent });
      },
    },
  },
});
