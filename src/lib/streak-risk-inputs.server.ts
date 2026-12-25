import { crewIsActive } from "./crew-lifecycle";
import { pactBounds, pactPhase } from "./pact-cycle";
import { localDateIn } from "./streak-rules";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { RiskGroupInput } from "@/lib/streak-risk-plan";
import type { hasNoCountingCrew } from "./personal-streak";
import { withSplitRestToday } from "./split-rest";

const PAGE = 1000;

async function fetchAll<T>(
  build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await build(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return out;
}

/**
 * Loads, in batches, every group of each user with their check-ins, rest rows
 * and freeze rows since `lookbackDays` ago — the inputs of streak-risk-plan.
 */
export async function loadRiskInputs(
  admin: SupabaseClient,
  userIds: string[],
  now: Date,
  lookbackDays: number,
): Promise<Map<string, RiskGroupInput[]>> {
  const result = new Map<string, RiskGroupInput[]>();
  if (userIds.length === 0) return result;
  const since = new Date(now.getTime() - lookbackDays * 24 * 3600 * 1000).toISOString().slice(0, 10);

  const [memberships, checkIns, freezes] = await Promise.all([
    fetchAll<{ user_id: string; group_id: string }>((from, to) =>
      admin.from("group_members").select("user_id, group_id").in("user_id", userIds).order("id").range(from, to),
    ),
    fetchAll<{ user_id: string; group_id: string; checkin_date: string }>((from, to) =>
      admin
        .from("check_ins")
        .select("user_id, group_id, checkin_date")
        .in("user_id", userIds)
        .gte("checkin_date", since)
        .order("id")
        .range(from, to),
    ),
    fetchAll<{ user_id: string; group_id: string; freeze_date: string; kind: string | null }>((from, to) =>
      admin
        .from("streak_freezes_used")
        .select("user_id, group_id, freeze_date, kind")
        .in("user_id", userIds)
        .gte("freeze_date", since)
        .order("id")
        .range(from, to),
    ),
  ]);

  const groupIds = [...new Set(memberships.map((m) => m.group_id))];
  const groups = groupIds.length
    ? await fetchAll<{ id: string; name: string; frequency: string | null; days_per_week: number | null; ended_at: string | null; start_date: string | null; duration_days: number | null; created_at: string }>(
        (from, to) =>
          admin.from("groups").select("id, name, frequency, days_per_week, ended_at, start_date, duration_days, created_at").is("ended_at", null).in("id", groupIds).order("id").range(from, to),
      )
    : [];
  const groupById = new Map(groups.filter(crewIsActive).map((g) => [g.id, g]));

  // Crews past their last pact day (in each member's own local date) send no reminders.
  const tzRows = await fetchAll<{ id: string; timezone: string | null }>((from, to) =>
    admin.from("profiles").select("id, timezone").in("id", userIds).order("id").range(from, to),
  );
  const tzByUser = new Map(tzRows.map((p) => [p.id, p.timezone || "UTC"]));

  const byUser = new Map<string, Map<string, RiskGroupInput>>();
  for (const m of memberships) {
    const g = groupById.get(m.group_id);
    if (!g) continue;
    const tz = tzByUser.get(m.user_id) ?? "UTC";
    const b = pactBounds({ start_date: g.start_date, duration_days: g.duration_days, created_on: localDateIn(tz, g.created_at ? new Date(g.created_at) : now) });
    if (pactPhase(localDateIn(tz, now), b.start, b.duration) === "over") continue;
    const byGroup = byUser.get(m.user_id) ?? new Map<string, RiskGroupInput>();
    byGroup.set(g.id, {
      groupId: g.id,
      name: g.name,
      schedule: { frequency: g.frequency, days_per_week: g.days_per_week },
      checkIns: new Set(),
      rests: new Set(),
      freezes: new Set(),
    });
    byUser.set(m.user_id, byGroup);
  }
  for (const c of checkIns) byUser.get(c.user_id)?.get(c.group_id)?.checkIns.add(c.checkin_date);
  for (const f of freezes) {
    const g = byUser.get(f.user_id)?.get(f.group_id);
    if (!g) continue;
    (f.kind === "rest" ? g.rests : g.freezes).add(f.freeze_date);
  }
  // A rest day in a member's training split covers today in crews that still have a rest day left.
  const splits = byUser.size
    ? await fetchAll<{ user_id: string; days: number[] | null; starts_on: string }>((from, to) =>
        admin.from("training_splits").select("user_id, days, starts_on").in("user_id", [...byUser.keys()]).order("user_id").range(from, to),
      ).catch(() => [])
    : [];
  const splitByUser = new Map(splits.filter((r) => r.days?.length).map((r) => [r.user_id, { days: r.days!, startsOn: r.starts_on }]));
  // The whole Mon–Sun week of rest days, whatever the caller's lookback: a short one must not make a used-up week look open.
  const weekSince = new Date(now.getTime() - 8 * 24 * 3600 * 1000).toISOString().slice(0, 10);
  const splitUsers = [...splitByUser.keys()];
  const weekRows = splitUsers.length && weekSince < since
    ? await fetchAll<{ user_id: string; group_id: string; freeze_date: string }>((from, to) =>
        admin.from("streak_freezes_used").select("user_id, group_id, freeze_date").in("user_id", splitUsers).eq("kind", "rest").gte("freeze_date", weekSince).order("id").range(from, to),
      )
    : [];
  const weekRests = new Map<string, Map<string, string[]>>();
  for (const r of weekRows) {
    const byGroup = weekRests.get(r.user_id) ?? new Map<string, string[]>();
    byGroup.set(r.group_id, [...(byGroup.get(r.group_id) ?? []), r.freeze_date]);
    weekRests.set(r.user_id, byGroup);
  }
  for (const [userId, byGroup] of byUser) {
    result.set(userId, withSplitRestToday([...byGroup.values()], splitByUser.get(userId), tzByUser.get(userId) ?? "UTC", now, weekRests.get(userId)));
  }
  return result;
}

export type SoloReminderInput = {
  crews: Parameters<typeof hasNoCountingCrew>[0];
  checkedInToday: boolean;
};

/** Batch loads the crew and solo-check-in facts for the 9 PM solo reminder. */
export async function loadSoloReminderInputs(
  admin: SupabaseClient,
  userIds: string[],
  timezoneById: Map<string, string>,
  now: Date,
): Promise<Map<string, SoloReminderInput>> {
  const result = new Map<string, SoloReminderInput>();
  if (!userIds.length) return result;
  const localDates = [...new Set(userIds.map((id) => localDateIn(timezoneById.get(id) ?? "UTC", now)))];
  const [memberships, soloCheckIns] = await Promise.all([
    fetchAll<{ user_id: string; groups: SoloReminderInput["crews"][number] | SoloReminderInput["crews"] }>((from, to) =>
      admin
        .from("group_members")
        .select("user_id, groups!inner(ended_at, start_date, duration_days, created_at)")
        .in("user_id", userIds)
        .order("id")
        .range(from, to),
    ),
    fetchAll<{ user_id: string; checkin_date: string }>((from, to) =>
      admin
        .from("check_ins")
        .select("user_id, checkin_date")
        .in("user_id", userIds)
        .is("group_id", null)
        .in("checkin_date", localDates)
        .order("id")
        .range(from, to),
    ),
  ]);
  const checked = new Set(soloCheckIns.map((row) => `${row.user_id}:${row.checkin_date}`));
  for (const userId of userIds) {
    result.set(userId, {
      crews: [],
      checkedInToday: checked.has(`${userId}:${localDateIn(timezoneById.get(userId) ?? "UTC", now)}`),
    });
  }
  for (const membership of memberships) {
    const crews = Array.isArray(membership.groups) ? membership.groups : [membership.groups];
    result.get(membership.user_id)?.crews.push(...crews);
  }
  return result;
}
