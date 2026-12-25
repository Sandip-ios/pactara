import type { SupabaseClient } from "@supabase/supabase-js";
import { dayCovered, localDateIn } from "@/lib/streak-rules";
import { alreadyNudgedResult, nudgeDecision, type NudgeResult } from "@/lib/nudge-rules";
import { activityOpenUrl } from "./activity-deeplink";

/**
 * The one nudge writer, shared by the app (nudgeMember, as the member) and the
 * iPhone widget (service client after its token check): same membership,
 * block, once-a-day and covered rules, same push.
 */
export async function sendNudge(supabase: SupabaseClient, userId: string, groupId: string, targetId: string): Promise<NudgeResult> {
  const data = { groupId, userId: targetId };
    const { blockedPairs } = await import('./safety.server');
    if ((await blockedPairs(supabase, userId)).has(data.userId)) {
      const result = nudgeDecision({ firstName: '', alreadyNudgedToday: false, targetCoveredToday: false, blocked: true });
      if (result) return result;
    }

    const { data: mine } = await supabase
      .from("group_members")
      .select("group_id, groups!inner(ended_at)").is("groups.ended_at", null)
      .eq("group_id", data.groupId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!mine) throw new Error("You are not in this group");
    if (data.userId === userId) throw new Error("You can't nudge yourself");

    const { data: theirs } = await supabase
      .from("group_members")
      .select("group_id, groups!inner(ended_at)").is("groups.ended_at", null)
      .eq("group_id", data.groupId)
      .eq("user_id", data.userId)
      .maybeSingle();
    if (!theirs) throw new Error("That member is not in this group");

    const [{ data: group }, { data: people }] = await Promise.all([
      supabase.from("groups").select("name, is_public, frequency, days_per_week").is("ended_at", null).eq("id", data.groupId).maybeSingle(),
      supabase.from("profiles").select("id, name, timezone").in("id", [userId, data.userId]),
    ]);
    const { crewPushAllowed } = await import("./public-crew");
    if (!crewPushAllowed("nudge", group?.is_public === true)) throw new Error("Nudges are off in public crews");
    const me = (people ?? []).find((p) => p.id === userId);
    const them = (people ?? []).find((p) => p.id === data.userId);
    const actor = ((me?.name as string) ?? "").split(" ")[0] || "Someone";
    const targetFirst = ((them?.name as string) ?? "").split(" ")[0] || "They";
    const groupName = (group?.name as string) ?? "your group";

    // Once-a-day rule uses the nudger's local date; "covered" uses the target's.
    const nudgerToday = localDateIn((me?.timezone as string | null) ?? "UTC");
    const targetToday = localDateIn((them?.timezone as string | null) ?? "UTC");

    const [{ data: prior }, { data: checkIns }, { data: covers }] = await Promise.all([
      supabase
        .from("member_nudges")
        .select("id")
        .eq("group_id", data.groupId)
        .eq("nudger_id", userId)
        .eq("target_id", data.userId)
        .eq("local_date", nudgerToday)
        .limit(1),
      supabase
        .from("check_ins")
        .select("checkin_date")
        .eq("group_id", data.groupId)
        .eq("user_id", data.userId)
        .eq("checkin_date", targetToday),
      supabase
        .from("streak_freezes_used")
        .select("freeze_date")
        .eq("group_id", data.groupId)
        .eq("user_id", data.userId)
        .eq("freeze_date", targetToday),
    ]);

    const checkedIn = new Set((checkIns ?? []).map((c) => c.checkin_date as string));
    const coveredDates = new Set((covers ?? []).map((f) => f.freeze_date as string));
    let targetCoveredToday = dayCovered(targetToday, checkedIn, coveredDates);
    if (!targetCoveredToday) {
      // A rest day in their training split counts as a rest day here while the crew has one left this week.
      const { restAllowance, weekEndIso, weekStartIso } = await import("@/lib/streak-rules");
      const { restUsedInWeek, splitRestCovers } = await import("@/lib/split-rest");
      const [{ data: splits }, { data: weekRests }] = await Promise.all([
        supabase.rpc("crew_split_days").eq("user_id", data.userId),
        supabase.from("streak_freezes_used").select("freeze_date").eq("group_id", data.groupId).eq("user_id", data.userId).eq("kind", "rest")
          .gte("freeze_date", weekStartIso(targetToday)).lte("freeze_date", weekEndIso(targetToday)),
      ]);
      const row = ((splits ?? []) as { days: number[] | null; starts_on: string }[])[0];
      targetCoveredToday = splitRestCovers({
        split: row?.days?.length ? { days: row.days, startsOn: row.starts_on } : null,
        today: targetToday, checkedIn: false, covered: false,
        allowance: restAllowance({ frequency: (group as { frequency?: string | null } | null)?.frequency ?? null, days_per_week: (group as { days_per_week?: number | null } | null)?.days_per_week ?? null }),
        restUsedThisWeek: restUsedInWeek((weekRests ?? []).map((r) => r.freeze_date as string), weekStartIso(targetToday), weekEndIso(targetToday)),
      });
    }
    const blocked = nudgeDecision({
      firstName: targetFirst,
      alreadyNudgedToday: (prior ?? []).length > 0,
      targetCoveredToday,
    });
    if (blocked) return blocked;

    // Record first; the unique (group, nudger, target, day) key stops double taps.
    const { error: insertError } = await supabase.from("member_nudges").insert({
      group_id: data.groupId,
      nudger_id: userId,
      target_id: data.userId,
      local_date: nudgerToday,
    });
    if (insertError) {
      if (insertError.code === "23505") return alreadyNudgedResult(targetFirst);
      throw new Error("Couldn't send that nudge");
    }

    const { notifyUsers } = await import("@/lib/notify.server");
    await notifyUsers(
      [data.userId],
      {
        title: `👋 ${actor} nudged you`,
        actorUserId: userId,
        body: `${groupName} is waiting on you today. You've got this.`,
        url: `/check-in?group=${data.groupId}`,
        newUrl: activityOpenUrl({ kind: "nudge", groupId: data.groupId }),
      },
      "nudges_enabled",
    );
    return { ok: true, message: `👋 Nudge sent to ${targetFirst}` };
}
