import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { localDateFor } from "@/lib/daily-posts.functions";
import { WORKOUT_SESSION_TTL_MS } from "@/lib/workouts.functions";
import { signAvatarThumbs } from "@/lib/media-urls";
import { crewParticipant } from "@/lib/public-crew";
import {
  addDaysIso,
  currentStreak,
  groupStreak as computeGroupStreak,
  localDateIn,
  weekStartIso,
  weeklyTarget,
} from "@/lib/streak-rules";
import {
  activityLabel,
  crewDueToday,
  crewMemberWeek,
  orderCrew,
  weekDotsLabel,
  type CrewDayState,
  type CrewTodayStatus,
} from "@/lib/crew-today";

/**
 * Everything the top of Home needs for one group, in one batched call:
 * crew bar (day n of duration, crew streak, weekly rule), Today card
 * (who's in, my check-in to share) and the "Crew today" row (each member's
 * today status and Mon–Sun week, in that member's own timezone).
 */

export type HomeCrewMember = {
  userId: string;
  name: string;
  firstName: string;
  avatarUrl: string | null;
  avatarColor: string;
  isYou: boolean;
  status: CrewTodayStatus;
  activityLabel: string | null;
  workouts: number;
  target: number;
  restDays: number;
  days: { date: string; state: CrewDayState }[];
  /** Read-only detail for the redesign's week grid; classic uses days above. */
  today: string;
  coverKinds: { date: string; kind: "rest" | "freeze" }[];
  weekLabel: string;
  streak: number;
  nudgedToday: boolean;
  nudgeAllowed?: boolean;
};

export type HomeCrew = {
  groupId: string;
  dayNumber: number;
  durationDays: number;
  weeklyTarget: number;
  memberCount: number;
  inCount: number;
  /** Members not covered by a rest/freeze row today. */
  dueCount: number;
  groupStreak: number;
  isPublic: boolean;
  /** "group" | "solo" | "partner" — only a solo crew is one person by design. */
  kind: string;
  myStreak: number;
  members: HomeCrewMember[];
  /** Today's own newest check-in that has a video or photo, for "Share your check-in". */
  myCheckIn: { id: string } | null;
  /** Public crews only: who else checked in today (newest first, at most 3) and how many in total. */
  publicToday?: {
    recent: { userId: string; firstName: string; name: string; avatarUrl: string | null; avatarColor: string; activityLabel: string | null }[];
    total: number;
  };
};

const STREAK_LOOKBACK_DAYS = 120;

export const getHomeCrew = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { groupId?: string | null }) => ({
    groupId: input?.groupId ? String(input.groupId) : null,
  }))
  .handler(async ({ context, data }): Promise<HomeCrew | null> => {
    const { supabase, userId } = context;
    const { blockedPairs } = await import('./safety.server');
    const blocked = await blockedPairs(supabase, userId);

    let groupId = data.groupId;
    if (groupId) {
      const { data: mine } = await supabase
        .from("group_members")
        .select("group_id, groups!inner(ended_at)").is("groups.ended_at", null)
        .eq("group_id", groupId)
        .eq("user_id", userId)
        .maybeSingle();
      if (!mine) groupId = null;
    }
    if (!groupId) {
      const { data: latest } = await supabase
        .from("group_members")
        .select("group_id, joined_at, groups!inner(ended_at)").is("groups.ended_at", null)
        .eq("user_id", userId)
        .order("joined_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      groupId = (latest?.group_id as string | undefined) ?? null;
    }
    if (!groupId) return null;

    const [{ data: group }, { data: roster }, { data: me }] = await Promise.all([
      supabase
        .from("groups")
        .select("id, owner_id, created_at, duration_days, start_date, frequency, days_per_week, is_public, kind").is("ended_at", null)
        .eq("id", groupId)
        .maybeSingle(),
      supabase
        .from("group_members")
        .select("user_id, joined_at, groups!inner(ended_at)").is("groups.ended_at", null)
        .eq("group_id", groupId)
        .order("joined_at", { ascending: true }),
      supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
    ]);
    if (!group) return null;
    const groupIsPublic = (group as { is_public?: boolean } | null)?.is_public === true;

    const viewerTz = (me?.timezone as string | null) || "UTC";
    const today = localDateFor(viewerTz);
    const windowStart = addDaysIso(today, -STREAK_LOOKBACK_DAYS);
    // Members ahead of the viewer's timezone may already be on tomorrow.
    const windowEnd = addDaysIso(today, 1);
    const weekWindowStart = addDaysIso(weekStartIso(today), -1);

    // Public crews never load every member's week: only you, plus a bounded "today" read below.
    const rosterIds = (roster ?? []).map((m) => m.user_id as string).filter(id => crewParticipant(groupIsPublic, group.owner_id, id));
    const memberIds = groupIsPublic ? rosterIds.filter((id) => id === userId) : rosterIds;
    const safeIds = memberIds.length ? memberIds : ["00000000-0000-0000-0000-000000000000"];

    const [profilesRes, checkInsRes, freezesRes, postsRes, workoutsRes, nudgesRes] = await Promise.all([
      supabase.from("profiles").select("id, name, avatar_color, avatar_url, timezone").in("id", safeIds),
      supabase
        .rpc('crew_checkin_status')
        .select("id, user_id, checkin_date, activity, mood, note, photo_url, created_at")
        .eq("group_id", groupId)
        .in("user_id", safeIds)
        .gte("checkin_date", windowStart)
        .lte("checkin_date", windowEnd)
        .limit(20000),
      supabase
        .from("streak_freezes_used")
        .select("user_id, freeze_date, kind")
        .eq("group_id", groupId)
        .in("user_id", safeIds)
        .gte("freeze_date", windowStart)
        .lte("freeze_date", windowEnd)
        .limit(20000),
      supabase
        .rpc('crew_daily_status')
        .select("user_id, local_date")
        .eq("group_id", groupId)
        .in("user_id", safeIds)
        .eq("check_in_missed", true)
        .gte("local_date", weekWindowStart)
        .lte("local_date", windowEnd),
      supabase
        .rpc('crew_workout_status')
        .select("user_id, started_at")
        .eq("group_id", groupId)
        .in("user_id", safeIds)
        .eq("status", "active")
        .gte("started_at", new Date(Date.now() - WORKOUT_SESSION_TTL_MS).toISOString()),
      supabase
        .from("member_nudges")
        .select("target_id")
        .eq("group_id", groupId)
        .eq("nudger_id", userId)
        .eq("local_date", today),
    ]);

    const profiles = new Map(
      (profilesRes.data ?? []).map((p) => [
        p.id as string,
        {
          name: ((p.name as string | null) ?? "").trim() || "Member",
          color: (p.avatar_color as string | null) ?? "#7C3AED",
          avatarPath: (p.avatar_url as string | null) ?? null,
          tz: (p.timezone as string | null) || viewerTz,
        },
      ]),
    );
    const avatarUrls = await signAvatarThumbs(
      supabase,
      [...profiles.values()].map((p) => p.avatarPath),
    );

    const setFor = (map: Map<string, Set<string>>, uid: string) => {
      let s = map.get(uid);
      if (!s) map.set(uid, (s = new Set()));
      return s;
    };
    const checkIns = new Map<string, Set<string>>();
    const covered = new Map<string, Set<string>>();
    const missed = new Map<string, Set<string>>();
    const activityByDay = new Map<string, string | null>();
    for (const r of checkInsRes.data ?? []) {
      setFor(checkIns, r.user_id as string).add(r.checkin_date as string);
      activityByDay.set(`${r.user_id}:${r.checkin_date}`, (r.activity as string | null) ?? null);
    }
    const coverKinds = new Map<string, { date: string; kind: "rest" | "freeze" }[]>();
    for (const r of freezesRes.data ?? []) {
      setFor(covered, r.user_id as string).add(r.freeze_date as string);
      const list = coverKinds.get(r.user_id as string) ?? [];
      list.push({ date: r.freeze_date as string, kind: r.kind === "freeze" ? "freeze" : "rest" });
      coverKinds.set(r.user_id as string, list);
    }
    for (const r of postsRes.data ?? []) setFor(missed, r.user_id as string).add(r.local_date as string);
    const working = new Set((workoutsRes.data ?? []).map((w) => w.user_id as string));
    const nudged = new Set((nudgesRes.data ?? []).map((n) => n.target_id as string));

    const schedule = {
      frequency: group.frequency as string | null,
      days_per_week: group.days_per_week as number | null,
    };

    // Personal ("Just me") streaks carry over into the crew streak number.
    const { soloDatesByUser } = await import("./personal-streak.server");
    const { withCarriedOver } = await import("./personal-streak");
    const soloByUser = await soloDatesByUser(memberIds);
    const members: HomeCrewMember[] = memberIds.map((uid) => {
      const prof = profiles.get(uid);
      const memberToday = localDateIn(prof?.tz ?? viewerTz);
      const ci = checkIns.get(uid) ?? new Set<string>();
      const cov = covered.get(uid) ?? new Set<string>();
      const week = crewMemberWeek(
        {
          today: memberToday,
          checkIns: ci,
          covered: cov,
          missed: missed.get(uid) ?? new Set<string>(),
          workingOut: working.has(uid),
        },
        schedule,
      );
      const kept = withCarriedOver(new Set([...ci, ...cov]), soloByUser.get(uid) ?? [], memberToday);
      const name = prof?.name ?? "Member";
      return {
        userId: uid,
        name,
        firstName: name.split(" ")[0] || name,
        avatarUrl: prof?.avatarPath ? avatarUrls.get(prof.avatarPath) ?? null : null,
        avatarColor: prof?.color ?? "#7C3AED",
        isYou: uid === userId,
        status: week.status,
        activityLabel:
          week.status === "done" ? activityLabel(activityByDay.get(`${uid}:${memberToday}`)) : null,
        workouts: week.workouts,
        target: week.target,
        restDays: week.restDays,
        days: week.days,
        today: memberToday,
        coverKinds: coverKinds.get(uid) ?? [],
        weekLabel: weekDotsLabel(week.workouts, week.restDays, week.missedDays),
        streak: currentStreak(new Set([...ci, ...(soloByUser.get(uid) ?? [])]), kept, memberToday),
        nudgedToday: nudged.has(uid),
        nudgeAllowed: !groupIsPublic && !blocked.has(uid),
      };
    });

    // Same group-streak rule as the Groups tab: every member who had joined
    // either checked in or had a rest/freeze row, in their own timezone.
    const isPublic = (group as { is_public?: boolean } | null)?.is_public === true;
    const groupStreak = isPublic ? 0 : computeGroupStreak(
      (roster ?? []).map((m) => {
        const uid = m.user_id as string;
        return {
          joinedOn: localDateIn(profiles.get(uid)?.tz ?? viewerTz, new Date(m.joined_at as string)),
          kept: new Set([...(checkIns.get(uid) ?? []), ...(covered.get(uid) ?? [])]),
          checkIns: checkIns.get(uid) ?? new Set<string>(),
        };
      }),
      today,
      STREAK_LOOKBACK_DAYS,
    );

    const duration = (group.duration_days as number | null) ?? 30;
    const start =
      (group.start_date as string | null) ?? localDateFor(viewerTz, new Date(group.created_at as string));
    const daysSinceStart = Math.floor(
      (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000,
    );

    // Today's own newest check-in with media, for "Share your check-in".
    const myRow = (checkInsRes.data ?? [])
      .filter((r) => r.user_id === userId && r.checkin_date === today && r.photo_url)
      .sort((x, y) => String(y.created_at ?? "").localeCompare(String(x.created_at ?? "")))[0];
    const myCheckIn: HomeCrew["myCheckIn"] = myRow ? { id: myRow.id as string } : null;

    const mine = members.find((m) => m.isYou);

    let publicToday: HomeCrew["publicToday"];
    if (groupIsPublic) {
      const { publicTodayOthers, ownTodayRows, PUBLIC_TODAY_ROW_LIMIT } = await import("./public-crew-today");
      // Candidates around the viewer's today; each member is then judged by their own today.
      const { data: todayRows } = await supabase
        .rpc("crew_checkin_status")
        .select("user_id, activity, created_at, checkin_date")
        .eq("group_id", groupId)
        .neq("user_id", group.owner_id)
        .gte("checkin_date", addDaysIso(today, -1))
        .lte("checkin_date", addDaysIso(today, 1))
        .order("created_at", { ascending: false })
        .limit(PUBLIC_TODAY_ROW_LIMIT);
      const candidates = (todayRows ?? []).map((r) => ({
        user_id: r.user_id as string,
        activity: (r.activity as string | null) ?? null,
        created_at: (r.created_at as string | null) ?? null,
        checkin_date: r.checkin_date as string,
      }));
      const candidateIds = [...new Set(candidates.map((r) => r.user_id))];
      const { data: tzRows } = candidateIds.length
        ? await supabase.from("profiles").select("id, timezone").in("id", candidateIds)
        : { data: [] as { id: string; timezone: string | null }[] };
      const tzByUser = new Map((tzRows ?? []).map((p) => [p.id as string, (p.timezone as string | null) ?? null]));
      const others = publicTodayOthers(ownTodayRows(candidates, tzByUser, userId, viewerTz), userId, blocked);
      const ids = others.recent.map((r) => r.userId);
      const { data: profs } = ids.length
        ? await supabase.from("profiles").select("id, name, avatar_color, avatar_url").in("id", ids)
        : { data: [] as { id: string; name: string | null; avatar_color: string | null; avatar_url: string | null }[] };
      const byId = new Map((profs ?? []).map((p) => [p.id as string, p]));
      const urls = await signAvatarThumbs(supabase, (profs ?? []).map((p) => (p.avatar_url as string | null) ?? null));
      publicToday = {
        total: others.total,
        recent: others.recent.map((r) => {
          const p = byId.get(r.userId);
          const name = ((p?.name as string | null) ?? "").trim() || "Member";
          const path = (p?.avatar_url as string | null) ?? null;
          return {
            userId: r.userId,
            name,
            firstName: name.split(" ")[0] || name,
            avatarUrl: path ? urls.get(path) ?? null : null,
            avatarColor: (p?.avatar_color as string | null) ?? "#7C3AED",
            activityLabel: activityLabel(r.activity),
          };
        }),
      };
    }
    return {
      groupId,
      dayNumber: Math.min(duration, Math.max(1, daysSinceStart + 1)),
      durationDays: duration,
      weeklyTarget: weeklyTarget(schedule),
      memberCount: groupIsPublic ? rosterIds.length : members.length,
      inCount: members.filter((m) => m.status === "done").length + (publicToday?.total ?? 0),
      dueCount: groupIsPublic ? rosterIds.length : crewDueToday(members.map((m) => m.status)),
      groupStreak,
      isPublic,
      kind: (group as { kind?: string }).kind ?? "group",
      myStreak: mine?.streak ?? 0,
      members: orderCrew(members),
      myCheckIn,
      ...(publicToday ? { publicToday } : {}),
    };
  });
