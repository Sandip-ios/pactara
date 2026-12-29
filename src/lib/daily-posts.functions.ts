import { createServerFn } from "@tanstack/react-start";
import { circuitNote } from "./workout-circuit";
import { countedCheckInId } from "./counted-check-in";
import { crewParticipant } from "./public-crew";
import { commentMediaKind, commentProblem, commentPush } from "@/lib/comment-media";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { SupabaseClient } from "@supabase/supabase-js";
import { signAvatarThumbs, signFeedMedia, signVideoPosters } from "./media-urls";
import {
  addDaysIso,
  currentStreak,
  groupStreak as computeGroupStreak,
  localDateIn,
  weekCounts,
  weekDayStates,
  weeklyTarget,
  weekStartIso,
  weekEndIso,
  restAllowance,
  type WeekDayState,
} from "./streak-rules";
import { memberOwnToday } from "./group-today-view";
import { feedDayNumber, type DayStat, type Reactor } from "./feed-view";
import { activityLabelFor, postShareNumbers, shareMediaKind, type ShareMediaKind } from "./share-post";
import { healthWorkoutSchema, healthVideoRequired, type HealthWorkout } from './health-workouts';
import { visibleTo, visiblePost } from './safety-rules';
import { activityOpenUrl } from "./activity-deeplink";
import { checkInSocialFor } from "./checkin-social";

/** Returns today's local date (YYYY-MM-DD) for the given IANA timezone. */
export function localDateFor(timezone: string, when: Date = new Date()): string {
  try {
    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    return fmt.format(when);
  } catch {
    return when.toISOString().slice(0, 10);
  }
}

/** Returns the local hour (0–23) for the given IANA timezone. */
export function localHourFor(timezone: string, when: Date = new Date()): number {
  try {
    const fmt = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      hour: "2-digit",
      hour12: false,
    });
    return parseInt(fmt.format(when), 10);
  } catch {
    return when.getUTCHours();
  }
}

import { zonedWallTimeToISO } from "./local-day-bounds";
export { zonedWallTimeToISO };

async function signAvatar(
  supabase: SupabaseClient,
  path: string | null | undefined,
): Promise<string | null> {
  if (!path) return null;
  const { data } = await supabase.storage.from("avatars").createSignedUrl(path, 60 * 60, { transform: { width: 192, height: 192, resize: "cover", quality: 75 } });
  return data?.signedUrl ?? null;
}

async function signPhoto(
  supabase: SupabaseClient,
  path: string | null | undefined,
): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  const { data } = await supabase.storage.from("chat-photos").createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

async function getMyGroupAndTz(
  supabase: SupabaseClient,
  userId: string,
  preferredGroupId?: string | null,
) {
  let groupId: string | null = null;
  if (preferredGroupId) {
    const { requireActiveCrew } = await import("./crew-lifecycle.server");
    await requireActiveCrew(supabase, preferredGroupId);
    const { data: member } = await supabase
      .from("group_members")
      .select("group_id, groups!inner(ended_at)").is("groups.ended_at", null)
      .eq("user_id", userId)
      .eq("group_id", preferredGroupId)
      .maybeSingle();
    if (member?.group_id) groupId = member.group_id;
  }
  if (!groupId) {
    const { data: membership } = await supabase
      .from("group_members")
      .select("group_id, joined_at, groups!inner(ended_at)").is("groups.ended_at", null)
      .eq("user_id", userId)
      .order("joined_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    groupId = membership?.group_id ?? null;
  }
  const { data: profile } = await supabase
    .from("profiles")
    .select("timezone")
    .eq("id", userId)
    .maybeSingle();
  return {
    groupId,
    timezone: profile?.timezone ?? "UTC",
  };
}

/**
 * Resolves the set of groups a post should land in.
 * - `groupIds` (multi-post): filtered down to real memberships.
 * - otherwise: the single preferred/most-recent group.
 */
async function getMyTargetGroupsAndTz(
  supabase: SupabaseClient,
  userId: string,
  preferredGroupId?: string | null,
  groupIds?: string[] | null,
) {
  if (groupIds && groupIds.length > 0) {
    const { data: members } = await supabase
      .from("group_members")
      .select("group_id, groups!inner(ended_at, start_date, duration_days, created_at)").is("groups.ended_at", null)
      .eq("user_id", userId)
      .in("group_id", groupIds);
    const { data: profile } = await supabase
      .from("profiles")
      .select("timezone")
      .eq("id", userId)
      .maybeSingle();
    const tz = profile?.timezone ?? "UTC";
    const today = localDateFor(tz);
    const { pactBounds, pactPhase } = await import("./pact-cycle");
    // A crew past its last pact day takes no new check-ins until it's renewed.
    const allowed = (members ?? []).filter((m) => {
      const g = m.groups as unknown as { start_date: string | null; duration_days: number | null; created_at: string };
      const b = pactBounds({ start_date: g.start_date, duration_days: g.duration_days, created_on: localDateFor(tz, new Date(g.created_at)) });
      return pactPhase(today, b.start, b.duration) !== "over";
    }).map((m) => m.group_id as string);
    if (allowed.length > 0) {
      return { groupIds: allowed, timezone: tz };
    }
    return { groupIds: [], timezone: "UTC" };
  }
  const { groupId, timezone } = await getMyGroupAndTz(supabase, userId, preferredGroupId);
  return { groupIds: groupId ? [groupId] : [], timezone };
}

export const saveMyTimezone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { timezone: string }) => ({
    timezone: String(input?.timezone ?? "UTC").slice(0, 64),
  }))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.timezone === "UTC") {
      const { data: existing } = await supabase
        .from("profiles")
        .select("timezone")
        .eq("id", userId)
        .maybeSingle();
      if (existing?.timezone && existing.timezone !== "UTC") {
        return { ok: true };
      }
    }
    const { error } = await supabase
      .from("profiles")
      .update({ timezone: data.timezone })
      .eq("id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

/** Posts an extra "what's on your mind" thought; appears as another node on today's timeline. */
export const postThought = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { text?: string; photoUrl?: string; groupId?: string | null }) => ({
    text: input?.text?.slice(0, 500)?.trim() ?? null,
    photoUrl: input?.photoUrl?.slice(0, 2000) ?? null,
    groupId: input?.groupId ?? null,
  }))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (!data.text && !data.photoUrl) throw new Error("Empty thought");

    const { groupId, timezone } = await getMyGroupAndTz(supabase, userId, data.groupId);
    if (!groupId) throw new Error("You're not in a group yet");

    const today = localDateFor(timezone);

    // Make sure a daily_posts row exists so the card renders.
    await supabase.from("daily_posts").upsert(
      { user_id: userId, group_id: groupId, local_date: today },
      { onConflict: "user_id,group_id,local_date" },
    );

    const { error } = await (supabase as any)
      .from("daily_thoughts")
      .insert({
        user_id: userId,
        group_id: groupId,
        local_date: today,
        text: data.text,
        photo_url: data.photoUrl,
      });
    if (error) throw new Error(error.message);

    // Bump the daily_posts updated_at so the card moves to the top.
    await supabase
      .from("daily_posts")
      .update({ updated_at: new Date().toISOString() } as any)
      .eq("user_id", userId)
      .eq("group_id", groupId)
      .eq("local_date", today);

    try {
      const { notifyGroupActivity, displayName } = await import("@/lib/notify.server");
      const name = await displayName(userId);
      await notifyGroupActivity(groupId, userId, {
        title: `${name} shared a thought`,
        body: data.text ? data.text.slice(0, 120) : "Tap to see it 💭",
        url: "/home",
      }, "thought");
    } catch (err) {
      console.warn("[thought] push failed", err);
    }

    return { ok: true };

  });

export const HEALTH_REUSED_MESSAGE = "You already posted this Health workout. Pick another one or check in without it.";

/** "Just me" check-in for a member with no active crew: counts toward the personal streak, never reaches a crew. */
async function recordSoloCheckIn(
  supabase: SupabaseClient,
  userId: string,
  data: { note: string | null; photoUrl: string | null; mood: string | null; activity: string | null; planDay: { userPlanId: string; week: number; day: number } | null; workoutSessionId: string | null; healthWorkout: HealthWorkout | null; shareWithFollowers: boolean; mealId: string | null; attemptId: string | null },
) {
  if (!data.photoUrl) throw new Error("Record a video to check in.");
  if (data.healthWorkout) throw new Error("Health workouts post to a crew. Check in without it, or join a crew.");
  const { hasNoActiveCrew, soloCheckInDates } = await import("./personal-streak.server");
  if (!(await hasNoActiveCrew(supabase, userId))) throw new Error("Pick a crew to check in to.");
  // Members can't read their own birthday column, so read it like the crew path does (server-side).
  const { data: prof } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
  const timezone = (prof?.timezone as string | null) || "UTC";
  const today = localDateFor(timezone);
  const { count: previousCount, error: countError } = await supabase.from("check_ins").select("id", { count: "exact", head: true }).eq("user_id", userId);
  const firstCheckIn = !countError && previousCount === 0;
  const { followersChoice } = await import("./new-checkin-form");
  const { isUnder18 } = await import("./redesign-profile");
  let share = false;
  if (data.shareWithFollowers) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: me } = await supabaseAdmin.from("profiles").select("birthday").eq("id", userId).maybeSingle();
    share = followersChoice(true, !me || isUnder18((me as { birthday?: string | null }).birthday ?? null));
  }
  const { data: rows, error } = await supabase.rpc("post_solo_check_in_attempt", {
    _attempt: data.attemptId ?? crypto.randomUUID(), _date: today,
    _note: data.note as string, _photo: data.photoUrl, _mood: data.mood as string, _activity: data.activity as string,
    _share: share, _meal: data.mealId as string,
  });
  if (error) throw new Error(error.message);
  const row = (rows ?? [])[0];
  if (!row) throw new Error("Could not save your check-in");
  const ids = [row.check_in_id];
  let plan: import("./workout-plans").PlanDayResult | null = null;
  if (data.planDay) {
    try {
      const { logPlanWorkout } = await import("./plan-progress.server");
      plan = await logPlanWorkout(supabase, userId, data.planDay, ids, today, timezone);
    } catch (err) { console.error("[check-in] plan log failed", err); }
  }
  if (data.workoutSessionId) {
    try {
      const { linkWorkoutToCheckIns } = await import("./lifts.server");
      await linkWorkoutToCheckIns(supabase, userId, data.workoutSessionId, ids);
    } catch (err) { console.error("[check-in] workout link failed", err); }
  }
  const { personalStreak } = await import("./personal-streak");
  const streak = Math.max(1, personalStreak(await soloCheckInDates(supabase, userId), today));
  return { ok: true as const, solo: true as const, checkInId: row.check_in_id, userId, firstCheckIn, newBadges: [] as number[], streakByGroup: {} as Record<string, number>, badgesByGroup: {} as Record<string, number[]>, countedByGroup: {} as Record<string, boolean>, groupCount: 0, plan, soloStreak: streak, today };
}

export const recordCheckIn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (input: {
      note?: string;
      photoUrl?: string;
      mood?: string;
      activity?: string;
      groupId?: string | null;
      groupIds?: string[] | null;
      planDay?: { userPlanId: string; week: number; day: number } | null;
      workoutSessionId?: string | null;
      healthWorkout?: HealthWorkout | null;
      shareWithFollowers?: boolean;
      mealId?: string | null;
      attemptId?: string | null;
      solo?: boolean;
    }) => ({
      note: input?.note?.slice(0, 500) ?? null,
      photoUrl: input?.photoUrl?.slice(0, 2000) ?? null,
      mood: input?.mood?.slice(0, 40) ?? null,
      activity: input?.activity?.slice(0, 40) ?? null,
      groupId: input?.groupId ?? null,
      groupIds: Array.isArray(input?.groupIds) ? input.groupIds.map(String).slice(0, 20) : null,
      planDay:
        input?.planDay && typeof input.planDay.userPlanId === "string" &&
        Number.isInteger(input.planDay.week) && Number.isInteger(input.planDay.day)
          ? { userPlanId: input.planDay.userPlanId, week: input.planDay.week, day: input.planDay.day }
          : null,
      workoutSessionId: typeof input?.workoutSessionId === "string" ? input.workoutSessionId.slice(0, 64) : null,
      healthWorkout: input?.healthWorkout ? healthWorkoutSchema.parse(input.healthWorkout) : null,
      shareWithFollowers: input?.shareWithFollowers === true,
      mealId: typeof input?.mealId === "string" && /^[0-9a-f-]{36}$/i.test(input.mealId) ? input.mealId : null,
      attemptId: typeof input?.attemptId === "string" && /^[0-9a-f-]{36}$/i.test(input.attemptId) ? input.attemptId : null,
      solo: input?.solo === true,
    }),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    if (data.solo) {
      const solo = await recordSoloCheckIn(supabase as SupabaseClient, userId, data);
      await (await import("./split-progress.server")).advanceSplitFor(supabase as SupabaseClient, userId);
      return solo;
    }
    const { groupIds, timezone } = await getMyTargetGroupsAndTz(
      supabase,
      userId,
      data.groupId,
      data.groupIds,
    );
    if (groupIds.length === 0) throw new Error("You're not in a group yet");

    if (data.mealId && data.healthWorkout) throw new Error('Use one attachment per check-in.');
    if (data.mealId && !data.photoUrl) throw new Error('Add a video to check in with this meal.');
    if (data.healthWorkout && !healthVideoRequired(data.photoUrl)) throw new Error('Add a video to check in with this Health workout.');
    if (data.healthWorkout && (data.workoutSessionId || data.planDay)) throw new Error('Use one workout per check-in.');
    const { count: previousCount, error: countError } = await supabase.from('check_ins').select('id', { count: 'exact', head: true }).eq('user_id', userId);
    const firstCheckIn = !countError && previousCount === 0;
    // Save Health crew copies and feed posts in one idempotent transaction.
    let shareWithFollowers = false;
    if (data.shareWithFollowers) {
      const { followersChoice } = await import('./new-checkin-form');
      const { isUnder18 } = await import('./redesign-profile');
      const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
      const { data: me } = await supabaseAdmin.from('profiles').select('birthday').eq('id', userId).maybeSingle();
      shareWithFollowers = followersChoice(true, !me || isUnder18((me as { birthday?: string | null }).birthday ?? null));
    }
    const healthPosted = new Map<string, string>();
    if (data.healthWorkout) {
      const { data: rows, error } = await supabase.rpc('post_health_check_in', {
        _groups: groupIds, _date: localDateFor(timezone), _note: data.note ?? '',
        _photo: data.photoUrl ?? '', _mood: data.mood ?? '', _activity: data.activity ?? '', _health: data.healthWorkout,
      });
      if (error) throw new Error(HEALTH_REUSED_MESSAGE);
      for (const row of rows ?? []) healthPosted.set(row.crew_id, row.check_in_id);
      // Owner-only flag on the caller's own new rows (no client UPDATE policy on check_ins).
      if (shareWithFollowers && healthPosted.size) await (await import('@/integrations/supabase/client.server')).supabaseAdmin.from('check_ins').update({ share_with_followers: true }).in('id', [...healthPosted.values()]).eq('user_id', userId);
    }

    const today = localDateFor(timezone);
    const newBadgeSet = new Set<number>();
    const streakByGroup: Record<string, number> = {};
    const badgesByGroup: Record<string, number[]> = {};
    const postedCheckInIds: string[] = [];
    // Sender photo + thumbnail for the check-in push, signed once for all crews.
    let pushMedia: Promise<{ avatarUrl: string | null; imageUrl: string | null }> | null = null;

    const countedByGroup: Record<string, boolean> = {};
    // One atomic, idempotent save for every crew: a retry with the same attempt id
    // returns the rows already saved and only adds crews that are still missing.
    type Saved = { id: string; isNew: boolean; counted: boolean };
    const saved = new Map<string, Saved>();
    if (healthPosted.size) {
      const { data: priorToday } = await supabase.from("check_ins").select("group_id, id").eq("user_id", userId).eq("checkin_date", today).in("group_id", groupIds);
      const healthIds = new Set(healthPosted.values());
      const alreadyIn = new Set(((priorToday ?? []) as { group_id: string; id: string }[]).filter((r) => !healthIds.has(r.id)).map((r) => r.group_id));
      for (const [gid, id] of healthPosted) saved.set(gid, { id, isNew: true, counted: !alreadyIn.has(gid) });
    } else {
      const { data: rows, error } = await supabase.rpc("post_check_in_attempt", {
        _attempt: data.attemptId ?? crypto.randomUUID(), _groups: groupIds, _date: today,
        _note: data.note as string, _photo: data.photoUrl as string, _mood: data.mood as string, _activity: data.activity as string,
        _share: shareWithFollowers, _meal: data.mealId as string,
      });
      if (error) throw new Error(error.message);
      for (const r of (rows ?? []) as { check_in_id: string; crew_id: string; is_new: boolean; counted: boolean }[]) saved.set(r.crew_id, { id: r.check_in_id, isNew: r.is_new, counted: r.counted });
    }
    for (const groupId of groupIds) {
      const row = saved.get(groupId);
      if (!row) continue;
      const counted = row.counted;
      countedByGroup[groupId] = counted;
      postedCheckInIds.push(row.id);
      const { data: postRow } = await supabase.from("daily_posts").select("id").eq("user_id", userId).eq("group_id", groupId).eq("local_date", today).maybeSingle();

      // A retry of a crew this attempt already saved: no second badge pass or push.
      if (!row.isNew) {
        badgesByGroup[groupId] = [];
        continue;
      }

      // A later same-day check-in is a normal post: no badges, no crew push.
      if (!counted) {
        badgesByGroup[groupId] = [];
        continue;
      }

      try {
        // Badges follow the streak the member is on now (same number as the
        // celebration and share cards), never an older run.
        const { awardBadgesForUser, keptDaysInGroup } = await import("./badges.functions");
        const { real, kept } = await keptDaysInGroup(supabase as SupabaseClient, userId, groupId);
        const streak = Math.max(1, currentStreak(real, kept, today));
        streakByGroup[groupId] = streak;
        const earned = await awardBadgesForUser(supabase as SupabaseClient, userId, groupId, { streak });
        badgesByGroup[groupId] = earned;
        for (const b of earned) newBadgeSet.add(b);
      } catch (err) {
        console.error("badge award failed", err);
      }

      try {
        const { notifyGroupActivity, displayName } = await import("@/lib/notify.server");
        const { checkInPushText } = await import("@/lib/checkin-push");
        const { checkInPushMedia } = await import("@/lib/checkin-push.server");
        pushMedia ??= checkInPushMedia(supabase as SupabaseClient, userId, data.photoUrl);
        const [name, { data: crew }, media] = await Promise.all([
          displayName(userId),
          supabase.from("groups").select("name, is_public").eq("id", groupId).maybeSingle(),
          pushMedia,
        ]);
        const { crewPushAllowed } = await import("@/lib/public-crew");
        if (!crewPushAllowed("check_in", crew?.is_public === true)) throw new PublicCrewMuted();
        const text = checkInPushText(name, crew?.name as string | null | undefined, data.activity);
        await notifyGroupActivity(groupId, userId, {
          ...text,
          url: postRow?.id ? `/home?post=${postRow.id}` : "/home",
          newUrl: postRow?.id ? activityOpenUrl({ kind: "checkin", groupId, postId: postRow.id }) : undefined,
          sender: { id: userId, name: name.trim().split(/\s+/)[0] || name, avatarUrl: media.avatarUrl },
          imageUrl: media.imageUrl,
          threadId: groupId,
        }, "check_in");
      } catch (err) {
        if (!(err instanceof PublicCrewMuted)) console.warn("[check-in] push failed", err);
      }
    }

    // Attach the plan day without advancing twice; retry completion if finish failed.
    let plan: import("./workout-plans").PlanDayResult | null = null;
    if (data.planDay) {
      try {
        const { logPlanWorkout } = await import("./plan-progress.server");
        plan = await logPlanWorkout(supabase as SupabaseClient, userId, data.planDay, postedCheckInIds, today, timezone);
      } catch (err) {
        console.error("[check-in] plan log failed", err);
      }
    }

    // A logged workout's summary rides along on the post (it counts like any check-in).
    if (data.workoutSessionId) {
      try {
        const { linkWorkoutToCheckIns } = await import("./lifts.server");
        await linkWorkoutToCheckIns(supabase as SupabaseClient, userId, data.workoutSessionId, postedCheckInIds);
      } catch (err) {
        console.error("[check-in] workout link failed", err);
      }
    }

    // A check-in on a training day counts as that day's split workout.
    await (await import("./split-progress.server")).advanceSplitFor(supabase as SupabaseClient, userId, today);

    return { ok: true as const, solo: false as const, checkInId: null as string | null, userId, firstCheckIn, newBadges: Array.from(newBadgeSet), streakByGroup, badgesByGroup, countedByGroup, groupCount: groupIds.length, plan, soloStreak: 0, today };

  });

export type TimelineNode =
  | {
      kind: "ritual";
      id: string;
      text: string;
      at: string;
    }
  | {
      kind: "ritual_missed";
      id: string;
      at: string;
    }
  | {
      kind: "thought";
      id: string;
      text: string | null;
      photoUrl: string | null;
      posterUrl?: string | null;
      at: string;
    }
  | {
      kind: "check_in";
      id: string;
      mood: string | null;
      activity: string | null;
      /** Set when the check-in finished a workout plan day. */
      plan?: { name: string; slug: string; week: number; day: number; dayName?: string | null } | null;
      /** Set when the check-in was posted after logging a workout. */
      workout?: FeedWorkout | null;
      health?: HealthWorkout | null;
      note: string | null;
      /** First check-in of this local day in this crew (the one that counts). */
      isCounted?: boolean;
      /** New version only: cheers and replies on this one check-in (unscoped rows sit on the day's first check-in). */
      social?: { reactors: Reactor[]; commentCount: number };
      photoUrl: string | null;
      posterUrl?: string | null;
      at: string;
    }
  | {
      kind: "check_in_missed";
      id: string;
      at: string;
      /** The missed day and the member's own "today", both in their timezone. */
      localDate: string;
      memberToday: string;
    }
  | {
      /** The day was covered by an automatic rest day — streak kept. */
      kind: "rested";
      id: string;
      at: string;
      /** The rested day and the member's own "today", both in their timezone. */
      localDate: string;
      memberToday: string;
    }
  | {
      kind: "pending";
      id: string;
    };

export type FeedWorkout = {
  title: string | null;
  exercises: number;
  sets: number;
  /** "3 rounds" or "3-round circuit" when it had one. */
  circuit?: string;
  minutes: number;
  /** The first personal best, for the gold chip: "Lateral raise 25 lb". */
  pr: string | null;
  prCount: number;
  /** Exercises that set a personal best, names only (the new version never shows weights). */
  prExercises?: string[];
};

export type ReactionSummary = { emoji: string; count: number; mine: boolean };

export type FeedItem = {
  id: string;
  groupId: string;
  userId: string;
  isMe: boolean;
  name: string;
  avatarColor: string;
  avatarUrl: string | null;
  localDate: string;
  updatedAt: string;
  nodes: TimelineNode[];
  reactions: ReactionSummary[];
  /** Who cheered and with which emoji (one reaction per person). */
  reactors: Reactor[];
  commentCount: number;
  lastCommentAt: string | null;
  /** Newest comment on this post, for the preview under the action row. */
  latestComment: CommentPreview | null;
  /** The member's streak in this group as of this post's local date. */
  dayNumber: number;
  /** Distinct check-in days in that Mon–Sun week, up to this post's date. */
  weekCount: number;
};

export type CommentPreview = {
  authorName: string;
  isMine: boolean;
  body: string;
  mediaKind: "photo" | "gif" | "video" | null;
  thumbUrl: string | null;
};

export type FeedMember = {
  userId: string;
  name: string;
  firstName: string;
  avatarUrl: string | null;
  avatarColor: string;
  isMe: boolean;
};

export type FeedMeta = {
  viewerToday: string;
  weeklyTarget: number;
  members: FeedMember[];
  /** Per feed day: who checked in, rested or missed, members due, crew streak. */
  days: DayStat[];
  /** Crewmates whose own day is still open with no check-in or rest. */
  notYet: { userId: string; closesAt: string; nudgedAt: string | null }[];
  /** Members whose own today is covered by a rest day or freeze, with no check-in. */
  restingToday?: string[];
  milestones: { id: string; userId: string; streakDays: number; localDate: string; postId: string | null }[];
};

const FEED_STREAK_LOOKBACK_DAYS = 120;

/** Workout summaries on check-ins (only check-ins in crews the viewer belongs to). */
async function workoutsForCheckIns(supabase: SupabaseClient, checkInIds: string[]): Promise<Map<string, FeedWorkout>> {
  const out = new Map<string, FeedWorkout>();
  if (!checkInIds.length) return out;
  const { data, error } = await supabase.rpc("workout_summaries_for_check_ins", { _check_in_ids: checkInIds });
  if (error) {
    console.error("[feed] workout summaries failed", error);
    return out;
  }
  for (const r of (data ?? []) as { check_in_id: string; title: string | null; summary: Record<string, unknown> | null }[]) {
    const s = (r.summary ?? {}) as { exercises?: number; sets?: number; minutes?: number; prs?: { name: string; weight: number; unit: string; reps: number }[]; items?: { circuit?: unknown }[] };
    const first = s.prs?.[0];
    const circuit = circuitNote(s.items ?? []);
    out.set(r.check_in_id, {
      title: r.title,
      exercises: s.exercises ?? 0,
      sets: s.sets ?? 0,
      ...(circuit ? { circuit } : {}),
      minutes: s.minutes ?? 0,
      pr: first ? `${first.name} ${first.weight ? `${first.weight} ${first.unit}` : `${first.reps} ${first.reps === 1 ? "rep" : "reps"}`}` : null,
      prCount: s.prs?.length ?? 0,
      prExercises: Array.from(new Set((s.prs ?? []).map((x) => x.name))),
    });
  }
  return out;
}


/** Plan day titles ("Push") for plan-tagged check-ins, keyed by check-in id. */
async function planDayNamesFor(
  supabase: SupabaseClient,
  tags: Map<string, { slug: string; week: number; day: number }>,
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  if (!tags.size) return out;
  const slugs = Array.from(new Set([...tags.values()].map((t) => t.slug)));
  const { data: plans } = await supabase.from("plans").select("id, slug").in("slug", slugs);
  const idBySlug = new Map(((plans ?? []) as { id: string; slug: string }[]).map((p) => [p.slug, p.id]));
  if (!idBySlug.size) return out;
  const { data: days } = await supabase
    .from("plan_days")
    .select("plan_id, day_number, week_number, title")
    .in("plan_id", [...idBySlug.values()]);
  const rows = (days ?? []) as { plan_id: string; day_number: number; week_number: number | null; title: string }[];
  for (const [checkInId, t] of tags) {
    const pid = idBySlug.get(t.slug);
    const match = rows.find((d) => d.plan_id === pid && d.day_number === t.day && d.week_number === t.week)
      ?? rows.find((d) => d.plan_id === pid && d.day_number === t.day && d.week_number === null);
    if (match) out.set(checkInId, match.title);
  }
  return out;
}

export type PostComment = {
  id: string;
  postId: string;
  userId: string;
  authorName: string;
  authorColor: string;
  authorAvatarUrl: string | null;
  body: string;
  mediaUrl: string | null;
  mediaKind: "image" | "video" | null;
  createdAt: string;
  isMine: boolean;
  /** The author or the check-in/post owner may delete it. */
  canDelete: boolean;
  likeCount: number;
  likedByMe: boolean;
  parentCommentId: string | null;
};

/** Days per feed page: today plus the 6 before it, then 7 more per scroll. */
const FEED_PAGE_DAYS = 7;

/** One page of the feed. `nextBefore` is the cursor for older days, null at the start of the group. */
export type GroupFeedPage = { items: FeedItem[]; meta: FeedMeta | null; nextBefore: string | null };

export const getGroupFeed = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input?: { groupId?: string | null; before?: string | null }) => ({
    groupId: input?.groupId ? String(input.groupId) : null,
    before: input?.before && /^\d{4}-\d{2}-\d{2}$/.test(String(input.before)) ? String(input.before) : null,
  }))
  .handler(async ({ context, data }): Promise<GroupFeedPage> => {
    const { supabase, userId } = context;
    const { blockedPairs } = await import('./safety.server');
    const blocked = await blockedPairs(supabase, userId);
    const { data: hiddenRows, error: hiddenError } = await supabase.from('hidden_posts').select('user_id, post_id').eq('user_id', userId);
    if (hiddenError) throw new Error('Could not load hidden posts');
    const visible = (postId: string) => visiblePost(userId, postId, hiddenRows ?? []);
    let groupId: string | null = data.groupId;
    if (groupId) {
      const { requireActiveCrew } = await import("./crew-lifecycle.server");
      await requireActiveCrew(supabase, groupId);
      const { data: m } = await supabase
        .from("group_members")
        .select("group_id, groups!inner(ended_at)").is("groups.ended_at", null)
        .eq("user_id", userId)
        .eq("group_id", groupId)
        .maybeSingle();
      if (!m) groupId = null;
    }
    if (!groupId) {
      ({ groupId } = await getMyGroupAndTz(supabase, userId));
    }
    if (!groupId) return { items: [], meta: null, nextBefore: null };
    const { requireActiveCrew } = await import("./crew-lifecycle.server");
    await requireActiveCrew(supabase, groupId);

    // The page covers 7 of the viewer's local days: today and the 6 before it,
    // or the 7 days before `before`. The first page has no upper bound so a
    // crewmate already on tomorrow still shows under Today.
    const now = new Date();
    const { data: viewerProfile } = await supabase.from("profiles").select("timezone").eq("id", userId).maybeSingle();
    const viewerToday = localDateIn((viewerProfile?.timezone as string | null) || "UTC", now);
    const windowEnd = data.before ? addDaysIso(data.before, -1) : viewerToday;
    const windowStart = addDaysIso(windowEnd, -(FEED_PAGE_DAYS - 1));
    const { data: feedGroup, error: feedGroupError } = await supabase.from("groups").select("is_public, owner_id").eq("id", groupId).single();
    if (feedGroupError) throw new Error(feedGroupError.message);
    const isPublic = feedGroup.is_public === true;

    let postsQuery = supabase
      .from("daily_posts")
      .select(
        "id, user_id, local_date, morning_ritual_text, morning_ritual_posted_at, morning_missed, check_in_missed, updated_at, created_at",
      )
      .eq("group_id", groupId)
      .gte("local_date", windowStart);
    if (isPublic) postsQuery = postsQuery.neq("user_id", feedGroup.owner_id);
    if (data.before) postsQuery = postsQuery.lt("local_date", data.before);
    let olderPostsQuery = supabase.from("daily_posts").select("local_date").eq("group_id", groupId).lt("local_date", windowStart);
    if (isPublic) olderPostsQuery = olderPostsQuery.neq("user_id", feedGroup.owner_id);
    const [{ data: posts, error }, olderRes, olderRestRes] = await Promise.all([
      postsQuery.order("updated_at", { ascending: false }).limit(1000),
      // The newest older day with anything on it; skips empty stretches.
      olderPostsQuery
        .order("local_date", { ascending: false })
        .limit(1)
        .maybeSingle(),
      // ...or with a rest day or freeze on it, which has no post of its own.
      isPublic ? Promise.resolve({ data: null }) : supabase
        .from("streak_freezes_used")
        .select("freeze_date")
        .eq("group_id", groupId)
        .lt("freeze_date", windowStart)
        .order("freeze_date", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    if (error) throw new Error(error.message);
    const olderPost = (olderRes.data?.local_date as string | undefined) ?? null;
    const olderRest = (olderRestRes.data?.freeze_date as string | undefined) ?? null;
    const olderDate = olderPost && olderRest ? (olderPost > olderRest ? olderPost : olderRest) : olderPost ?? olderRest;
    const nextBefore = olderDate ? addDaysIso(olderDate, 1) : null;
    // No posts this week can still mean rest days and today's crew rows, so carry on.
    const noRows = Promise.resolve({ data: [] as any[], error: null });

    const postIds = (posts ?? []).map((p) => p.id);
    const posterIds = Array.from(new Set((posts ?? []).map((p) => p.user_id)));
    const dates = Array.from(new Set((posts ?? []).map((p) => p.local_date)));
    const historyStart = addDaysIso(windowStart, -FEED_STREAK_LOOKBACK_DAYS);
    const recentNudgeDay = addDaysIso(now.toISOString().slice(0, 10), -1);

    const [
      groupRes,
      rosterRes,
      checkInsResult,
      thoughtsResult,
      reactionsResult,
      commentsResult,
      freezesResult,
      historyRes,
      badgesRes,
      nudgesRes,
    ] = await Promise.all([
      supabase.from("groups").select("frequency, days_per_week").eq("id", groupId).maybeSingle(),
      supabase.from("group_members").select("user_id, joined_at, groups!inner(ended_at)").is("groups.ended_at", null).eq("group_id", groupId),
      postIds.length
        ? supabase
            .from("check_ins")
            .select("id, user_id, checkin_date, mood, activity, note, photo_url, created_at, health_workout")
            .eq("group_id", groupId)
            .in("user_id", posterIds)
            .in("checkin_date", dates)
        : noRows,
      postIds.length
        ? (supabase as any)
            .from("daily_thoughts")
            .select("id, user_id, local_date, text, photo_url, created_at")
            .eq("group_id", groupId)
            .in("user_id", posterIds)
            .in("local_date", dates)
        : noRows,
      postIds.length
        ? (supabase as any)
            .from("post_reactions")
            .select("post_id, check_in_id, user_id, emoji, created_at")
            .in("post_id", postIds)
            .order("created_at", { ascending: true })
        : noRows,
      postIds.length
        ? (supabase as any)
            .from("post_comments")
            .select("id, post_id, check_in_id, user_id, body, media_url, media_type, created_at")
            .in("post_id", postIds)
        : noRows,
      // Rest days and streak freezes: those days are kept, never "missed".
      supabase
        .from("streak_freezes_used")
        .select("user_id, freeze_date, kind")
        .eq("group_id", groupId)
        .gte("freeze_date", historyStart)
        .limit(20000),
      // Check-in days for streaks (Day n, crew streak) and day headers.
      supabase
        .rpc('crew_checkin_status')
        .select("user_id, checkin_date")
        .eq("group_id", groupId)
        .gte("checkin_date", historyStart)
        .order("checkin_date", { ascending: false })
        .limit(20000),
      (data.before
        ? supabase
            .from("earned_badges")
            .select("id, user_id, streak_days, earned_at, announced")
            .eq("group_id", groupId)
            .gte("earned_at", `${addDaysIso(windowStart, -1)}T00:00:00Z`)
            .lt("earned_at", `${addDaysIso(data.before, 1)}T12:00:00Z`)
        : supabase
            .from("earned_badges")
            .select("id, user_id, streak_days, earned_at, announced")
            .eq("group_id", groupId)
            .gte("earned_at", `${addDaysIso(windowStart, -1)}T00:00:00Z`)),
      supabase
        .from("member_nudges")
        .select("target_id, local_date, created_at")
        .eq("group_id", groupId)
        .eq("nudger_id", userId)
        .gte("local_date", recentNudgeDay),
    ]);

    const schedule = {
      frequency: (groupRes.data?.frequency as string | null) ?? null,
      days_per_week: (groupRes.data?.days_per_week as number | null) ?? null,
    };
    const roster = ((rosterRes.data ?? []) as { user_id: string; joined_at: string }[]).filter(r => crewParticipant(isPublic, feedGroup.owner_id, r.user_id));
    const rawReactions = visibleTo(((reactionsResult as any).data ?? []) as { post_id: string; check_in_id: string | null; user_id: string; emoji: string }[], blocked, r => r.user_id);
    const rawComments = visibleTo(((commentsResult as any).data ?? []) as {
      id: string; post_id: string; check_in_id: string | null; user_id: string; body: string | null;
      media_url: string | null; media_type: string | null; created_at: string;
    }[], blocked, r => r.user_id);

    const commentsByPost = new Map<string, (string | null)[]>();
    for (const c of rawComments) commentsByPost.set(c.post_id, [...(commentsByPost.get(c.post_id) ?? []), c.check_in_id ?? null]);
    const commentCountByPost = new Map<string, number>();
    const latestByPost = new Map<string, (typeof rawComments)[number]>();
    for (const c of rawComments) {
      commentCountByPost.set(c.post_id, (commentCountByPost.get(c.post_id) ?? 0) + 1);
      const prev = latestByPost.get(c.post_id);
      if (!prev || prev.created_at < c.created_at) latestByPost.set(c.post_id, c);
    }

    // One profiles read for everyone the feed names: posters, crew, cheerers, commenters.
    const peopleIds = Array.from(
      new Set([
        ...posterIds,
        ...roster.map((r) => r.user_id),
        ...rawReactions.map((r) => r.user_id),
        ...[...latestByPost.values()].map((c) => c.user_id),
        userId,
      ]),
    );
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, name, avatar_color, avatar_url, timezone")
      .in("id", peopleIds);
    const tzMap = new Map((profiles ?? []).map((p) => [p.id, (p.timezone as string | null) || "UTC"]));

    const protectedKind = new Map<string, string>();
    const coveredByUser = new Map<string, Set<string>>();
    const checkInDaysByUser = new Map<string, Set<string>>();
    const setFor = (map: Map<string, Set<string>>, uid: string) => {
      let s = map.get(uid);
      if (!s) map.set(uid, (s = new Set()));
      return s;
    };
    for (const f of (freezesResult.data ?? []) as { user_id: string; freeze_date: string; kind: string }[]) {
      protectedKind.set(`${f.user_id}|${f.freeze_date}`, f.kind);
      setFor(coveredByUser, f.user_id).add(f.freeze_date);
    }
    for (const c of (historyRes.data ?? []) as { user_id: string; checkin_date: string }[]) {
      setFor(checkInDaysByUser, c.user_id).add(c.checkin_date);
    }

    const reactionsByPost = new Map<string, ReactionSummary[]>();
    const reactorsByPost = new Map<string, { user_id: string; emoji: string }[]>();
    const reactorsByPostCheckIn = new Map<string, { user_id: string; emoji: string; check_in_id: string | null }[]>();
    for (const r of rawReactions) {
      reactorsByPostCheckIn.set(r.post_id, [...(reactorsByPostCheckIn.get(r.post_id) ?? []), r]);
      const list = reactionsByPost.get(r.post_id) ?? [];
      const existing = list.find((x) => x.emoji === r.emoji);
      if (existing) {
        existing.count += 1;
        if (r.user_id === userId) existing.mine = true;
      } else {
        list.push({ emoji: r.emoji, count: 1, mine: r.user_id === userId });
      }
      reactionsByPost.set(r.post_id, list);
      const people = reactorsByPost.get(r.post_id) ?? [];
      if (!people.some((x) => x.user_id === r.user_id)) people.push({ user_id: r.user_id, emoji: r.emoji });
      reactorsByPost.set(r.post_id, people);
    }

    const rawCheckIns = (checkInsResult.data ?? []).filter(row => visible(row.id));
    const rawThoughts = ((thoughtsResult.data ?? []) as {
      id: string; user_id: string; local_date: string; text: string | null;
      photo_url: string | null; created_at: string;
    }[]).filter(row => visible(row.id));
    const avatarPaths = Array.from(new Set((profiles ?? []).map((p) => p.avatar_url).filter((path): path is string => !!path)));
    const commentMediaPaths = [...latestByPost.values()]
      .filter((c) => commentMediaKind(c.media_url, c.media_type) !== "video")
      .map((c) => c.media_url);
    const photoPaths = Array.from(new Set([...rawCheckIns, ...rawThoughts]
      .map((item) => item.photo_url as string | null)
      .concat(commentMediaPaths)
      .filter((path): path is string => !!path && !path.startsWith("http"))));
    // Two requests, regardless of how many repeated assets appear in the feed.
    // Avatars and photos are resized server-side to their display size.
    const [avatarUrls, photoUrls, posterUrls, planTags, workoutTags] = await Promise.all([
      signAvatarThumbs(supabase as SupabaseClient, avatarPaths),
      signFeedMedia(supabase as SupabaseClient, photoPaths),
      signVideoPosters(supabase as SupabaseClient, photoPaths),
      import("./plan-progress.server").then(({ planTagsForCheckIns }) =>
        planTagsForCheckIns(supabase as SupabaseClient, rawCheckIns.map((c) => c.id as string)),
      ),
      workoutsForCheckIns(supabase as SupabaseClient, rawCheckIns.map((c) => c.id as string)),
    ]);
    const resolvePoster = (path: string | null | undefined) => (path ? posterUrls.get(path) ?? null : null);
    const resolvePhoto = (path: string | null | undefined) => !path ? null : path.startsWith("http") ? path : photoUrls.get(path) ?? null;
    const profileMap = new Map(
        (profiles ?? []).map((p) => [
          p.id,
          {
            name: ((p.name as string | null) ?? "").trim() || "Member",
            avatar_color: (p.avatar_color as string | null) ?? "#22C55E",
            avatar_url: p.avatar_url ? avatarUrls.get(p.avatar_url) ?? null : null,
          },
        ] as const),
    );
    const firstNameOf = (uid: string) => (profileMap.get(uid)?.name ?? "Member").split(" ")[0] || "Member";
    const toReactor = (r: { user_id: string; emoji: string }): Reactor => {
      const rp = profileMap.get(r.user_id);
      return {
        userId: r.user_id,
        name: rp?.name ?? "Member",
        firstName: firstNameOf(r.user_id),
        avatarUrl: rp?.avatar_url ?? null,
        avatarColor: rp?.avatar_color ?? "#22C55E",
        emoji: r.emoji,
        isMe: r.user_id === userId,
      };
    };
    const planDayNames = await planDayNamesFor(supabase as SupabaseClient, planTags);

    const checkIns = rawCheckIns.map((ci) => ({
        ...ci,
        photo_url: resolvePhoto(ci.photo_url),
        poster_url: resolvePoster(ci.photo_url),
      }));
    const thoughts = rawThoughts.map((t) => ({
        ...t,
        photo_url: resolvePhoto(t.photo_url),
        poster_url: resolvePoster(t.photo_url),
      }));

    const items: FeedItem[] = visibleTo(posts ?? [], blocked, p => p.user_id).filter(p => visible(p.id)).map((p) => {
      const prof = profileMap.get(p.user_id);
      const nodes: TimelineNode[] = [];

      const tz = tzMap.get(p.user_id) ?? "UTC";
      const todayLocal = localDateFor(tz, now);
      const isPastDay = p.local_date < todayLocal;
      // Commitments posted before the daily commitment was retired stay in
      // history. No new ones are created and no "missed commitment" tiles show.
      if (p.morning_ritual_text) {
        nodes.push({
          kind: "ritual",
          id: `r-${p.id}`,
          text: p.morning_ritual_text,
          at: p.morning_ritual_posted_at ?? p.created_at,
        });
      }

      // Thoughts for this user + date
      const myThoughts = thoughts
        .filter((t) => t.user_id === p.user_id && t.local_date === p.local_date)
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
      for (const t of myThoughts) {
        nodes.push({
          kind: "thought",
          id: `t-${t.id}`,
          text: t.text ?? null,
          photoUrl: t.photo_url ?? null,
          posterUrl: t.poster_url ?? null,
          at: t.created_at,
        });
      }

      // Check-ins for this user + date
      const myCheckIns = checkIns
        .filter((c) => c.user_id === p.user_id && c.checkin_date === p.local_date)
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
      const countedId = countedCheckInId(myCheckIns);
      const firstCheckInId = myCheckIns[0]?.id ?? null;
      const postReactors = (reactorsByPostCheckIn.get(p.id) ?? []).map((r) => ({ checkInId: r.check_in_id, userId: r.user_id, emoji: r.emoji }));
      const postComments = (commentsByPost.get(p.id) ?? []).map((checkInId) => ({ checkInId }));
      for (const c of myCheckIns) {
        const social = checkInSocialFor(c.id, firstCheckInId, postReactors, postComments);
        nodes.push({
          kind: "check_in",
          id: `c-${c.id}`,
          mood: c.mood,
          activity: c.activity,
          plan: planTags.has(c.id) ? { ...planTags.get(c.id)!, dayName: planDayNames.get(c.id) ?? null } : null,
          workout: workoutTags.get(c.id) ?? null,
          health: healthWorkoutSchema.safeParse(c.health_workout).success ? healthWorkoutSchema.parse(c.health_workout) : null,
          note: c.note,
          isCounted: c.id === countedId,
          social: {
            reactors: social.reactors.map((r) => toReactor({ user_id: r.userId, emoji: r.emoji })),
            commentCount: social.commentCount,
          },
          photoUrl: c.photo_url ?? null,
          posterUrl: c.poster_url ?? null,
          at: c.created_at,
        });
      }

      // A closed day with no check-in shows "missed check-in" once the nightly
      // job has flagged it (or it carried an old commitment). A plain "what's
      // on your mind" update today is just an update, not a pending check-in.
      const coveredBy = protectedKind.get(`${p.user_id}|${p.local_date}`);
      if (myCheckIns.length === 0 && coveredBy) {
        nodes.push({
          kind: "rested",
          id: `rest-${p.id}`,
          at: zonedWallTimeToISO(tz, p.local_date, 23, 59),
          localDate: p.local_date,
          memberToday: todayLocal,
        });
      } else if (
        myCheckIns.length === 0 &&
        isPastDay &&
        !coveredBy &&
        (p.check_in_missed || Boolean(p.morning_ritual_text))
      ) {
        nodes.push({
          kind: "check_in_missed",
          id: `cm-${p.id}`,
          at: zonedWallTimeToISO(tz, p.local_date, 23, 59),
          localDate: p.local_date,
          memberToday: todayLocal,
        });
      }

      const memberCheckIns = new Set(checkInDaysByUser.get(p.user_id) ?? []);
      for (const c of myCheckIns) memberCheckIns.add(c.checkin_date);
      const latest = latestByPost.get(p.id);
      const latestKind = latest ? commentMediaKind(latest.media_url, latest.media_type) : null;

      return {
        id: p.id,
        groupId: groupId as string,
        userId: p.user_id,
        isMe: p.user_id === userId,
        name: prof?.name ?? "Member",
        avatarColor: prof?.avatar_color ?? "#22C55E",
        avatarUrl: prof?.avatar_url ?? null,
        localDate: p.local_date,
        updatedAt: p.updated_at,
        nodes,
        reactions: reactionsByPost.get(p.id) ?? [],
        reactors: (reactorsByPost.get(p.id) ?? []).map((r) => {
          const rp = profileMap.get(r.user_id);
          return {
            userId: r.user_id,
            name: rp?.name ?? "Member",
            firstName: firstNameOf(r.user_id),
            avatarUrl: rp?.avatar_url ?? null,
            avatarColor: rp?.avatar_color ?? "#22C55E",
            emoji: r.emoji,
            isMe: r.user_id === userId,
          };
        }),
        commentCount: commentCountByPost.get(p.id) ?? 0,
        lastCommentAt: latest?.created_at ?? null,
        latestComment: latest
          ? {
              authorName: latest.user_id === userId ? "You" : firstNameOf(latest.user_id),
              isMine: latest.user_id === userId,
              body: latest.body ?? "",
              mediaKind: latestKind,
              thumbUrl: latestKind && latestKind !== "video" ? resolvePhoto(latest.media_url) : null,
            }
          : null,
        dayNumber: myCheckIns.length
          ? feedDayNumber(memberCheckIns, coveredByUser.get(p.user_id) ?? [], p.local_date)
          : 0,
        weekCount: weekCounts(memberCheckIns, p.local_date).thisWeek,
      };
    });

    // Crew-wide day stats, each member on their own local dates.
    const crew = roster.map((r) => {
      const tz = tzMap.get(r.user_id) ?? "UTC";
      return {
        userId: r.user_id,
        tz,
        today: localDateIn(tz, now),
        joinedOn: localDateIn(tz, new Date(r.joined_at)),
        checkIns: checkInDaysByUser.get(r.user_id) ?? new Set<string>(),
        covered: coveredByUser.get(r.user_id) ?? new Set<string>(),
      };
    });
    const streakInputs = crew.map((m) => ({ joinedOn: m.joinedOn, checkIns: m.checkIns, kept: new Set([...m.checkIns, ...m.covered]) }));
    // Every day of the page, so quiet days (only rests or misses) still get a row.
    const dayDates: string[] = [];
    for (let d = windowEnd; d >= windowStart; d = addDaysIso(d, -1)) dayDates.push(d);
    const days: DayStat[] = dayDates.map((date) => {
      const checkedIn: string[] = [];
      const rested: string[] = [];
      const missed: string[] = [];
      let joined = 0;
      for (const m of crew) {
        if (m.joinedOn > date) continue;
        joined += 1;
        if (m.checkIns.has(date)) checkedIn.push(m.userId);
        else if (m.covered.has(date)) rested.push(m.userId);
        else if (date < m.today) missed.push(m.userId);
      }
      return {
        date,
        checkedIn,
        rested,
        missed,
        due: joined - rested.length,
        groupStreak: isPublic ? 0 : computeGroupStreak(streakInputs, date, FEED_STREAK_LOOKBACK_DAYS),
      };
    });

    const myNudgeDay = viewerToday;
    const nudgedAt = new Map<string, string>();
    for (const n of (nudgesRes.data ?? []) as { target_id: string; local_date: string; created_at: string }[]) {
      if (n.local_date === myNudgeDay) nudgedAt.set(n.target_id, n.created_at);
    }
    // "Hasn't checked in yet" rows belong to today, so only the first page has them.
    const notYet = crew
      .filter((m) => !isPublic && !data.before && m.userId !== userId && !blocked.has(m.userId) && !m.checkIns.has(m.today) && !m.covered.has(m.today))
      .map((m) => ({
        userId: m.userId,
        closesAt: zonedWallTimeToISO(m.tz, addDaysIso(m.today, 1), 0, 0),
        nudgedAt: nudgedAt.get(m.userId) ?? null,
      }));

    // Today's own day already covered by a rest day or freeze, check-in or not posted.
    const restingToday = data.before || isPublic
      ? []
      : crew.filter((m) => !m.checkIns.has(m.today) && m.covered.has(m.today)).map((m) => m.userId);

    // Streak badges (3 days and up); the 1-day badge is every first check-in.
    const milestones = ((badgesRes.data ?? []) as unknown as { id: string; user_id: string; streak_days: number; earned_at: string; announced: boolean }[])
      .filter((b) => !isPublic && b.announced !== false && b.streak_days >= 3 && !blocked.has(b.user_id))
      .map((b) => {
        const localDate = localDateIn(tzMap.get(b.user_id) ?? "UTC", new Date(b.earned_at));
        const post = (posts ?? []).find((p) => p.user_id === b.user_id && p.local_date === localDate);
        return { id: b.id, userId: b.user_id, streakDays: b.streak_days, localDate, postId: post?.id ?? null };
      })
      .filter((m) => m.localDate >= windowStart && (!data.before || m.localDate < data.before));

    const members: FeedMember[] = peopleIds.filter(uid => crewParticipant(isPublic, feedGroup.owner_id, uid)).map((uid) => {
      const prof = profileMap.get(uid);
      return {
        userId: uid,
        name: prof?.name ?? "Member",
        firstName: firstNameOf(uid),
        avatarUrl: prof?.avatar_url ?? null,
        avatarColor: prof?.avatar_color ?? "#22C55E",
        isMe: uid === userId,
      };
    });

    return {
      items,
      meta: {
        viewerToday,
        weeklyTarget: weeklyTarget(schedule),
        members,
        days: isPublic ? days.map(d => ({ ...d, missed: [], rested: [] })) : days,
        notYet,
        restingToday,
        milestones,
      },
      nextBefore,
    };
  });

export const deleteCheckIn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { checkInId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await (supabase as any)
      .from("check_ins")
      .delete()
      .eq("id", data.checkInId)
      .eq("user_id", userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const togglePostReaction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { postId: string; emoji: string; checkInId?: string | null }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { requireInteraction } = await import('./safety.server');
    await requireInteraction(supabase, userId, 'daily_posts', data.postId);
    const { data: existing } = await (supabase as any)
      .from("post_reactions")
      .select("id")
      .eq("post_id", data.postId)
      .eq("user_id", userId)
      .eq("emoji", data.emoji)
      .filter("check_in_id", data.checkInId ? "eq" : "is", data.checkInId ?? null)
      .maybeSingle();
    if (existing?.id) {
      const { error } = await (supabase as any).from("post_reactions").delete().eq("id", existing.id);
      if (error) throw new Error(error.message);
      return { active: false };
    }
    const { error: clearError } = await (supabase as any)
      .from("post_reactions")
      .delete()
      .eq("post_id", data.postId)
      .eq("user_id", userId)
      .filter("check_in_id", data.checkInId ? "eq" : "is", data.checkInId ?? null);
    if (clearError) throw new Error(clearError.message);
    const { error } = await (supabase as any)
      .from("post_reactions")
      .insert({ post_id: data.postId, user_id: userId, emoji: data.emoji, check_in_id: data.checkInId ?? null });
    if (error) throw new Error(error.message);
    await (async () => {
      try {
        const { notifyPostAuthor } = await import("@/lib/notify.server");
        await notifyPostAuthor(data.postId, userId, (name) => ({
          title: `${name} reacted ${data.emoji}`,
          body: "Someone reacted to your post",
          url: `/home?post=${data.postId}`,
          newUrl: activityOpenUrl({ kind: "reaction", postId: data.postId, checkInId: data.checkInId ?? null }),
        }));
      } catch (err) {
        console.warn("[reaction] push failed", err);
      }
    })();
    return { active: true };

  });

export const setPostReaction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { postId: string; emoji: string; checkInId?: string | null }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { requireInteraction } = await import('./safety.server');
    await requireInteraction(supabase, userId, 'daily_posts', data.postId);
    const { error: clearError } = await (supabase as any)
      .from("post_reactions")
      .delete()
      .eq("post_id", data.postId)
      .eq("user_id", userId)
      .filter("check_in_id", data.checkInId ? "eq" : "is", data.checkInId ?? null);
    if (clearError) throw new Error(clearError.message);
    const { error } = await (supabase as any)
      .from("post_reactions")
      .insert({ post_id: data.postId, user_id: userId, emoji: data.emoji, check_in_id: data.checkInId ?? null });
    if (error) throw new Error(error.message);
    await (async () => {
      try {
        const { notifyPostAuthor } = await import("@/lib/notify.server");
        await notifyPostAuthor(data.postId, userId, (name) => ({
          title: `${name} reacted ${data.emoji}`,
          body: "Someone reacted to your post",
          url: `/home?post=${data.postId}`,
          newUrl: activityOpenUrl({ kind: "reaction", postId: data.postId, checkInId: data.checkInId ?? null }),
        }));
      } catch (err) {
        console.warn("[reaction] push failed", err);
      }
    })();
    return { active: true };

  });

export const addPostComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (data: {
      postId: string;
      body?: string | null;
      mediaUrl?: string | null;
      mediaType?: string | null;
      parentCommentId?: string | null;
      checkInId?: string | null;
    }) => data,
  )
  .handler(async ({ data, context }) => {
    const body = (data.body ?? "").trim();
    const mediaUrl = data.mediaUrl?.trim() || null;
    const mediaType = mediaUrl ? data.mediaType?.trim() || null : null;
    const problem = commentProblem(body, mediaUrl);
    if (problem) throw new Error(problem);
    const { supabase, userId } = context;
    const { requireInteraction } = await import('./safety.server');
    await requireInteraction(supabase, userId, 'daily_posts', data.postId);
    if (data.parentCommentId) await requireInteraction(supabase, userId, 'post_comments', data.parentCommentId);

    // Instagram/Facebook style: one level of nesting. Replying to a reply
    // attaches to the same top-level thread.
    let parentId: string | null = null;
    let checkInId: string | null = data.checkInId ?? null;
    if (data.parentCommentId) {
      const { data: parent } = await (supabase as any)
        .from("post_comments")
        .select("id, parent_comment_id, post_id, check_in_id")
        .eq("id", data.parentCommentId)
        .maybeSingle();
      if (parent?.id && parent.post_id === data.postId) {
        parentId = parent.parent_comment_id ?? parent.id;
        // A reply stays on the same check-in as its thread.
        checkInId = parent.check_in_id ?? null;
      }
    }

    const { data: insertedComment, error } = await (supabase as any).from("post_comments").insert({
      post_id: data.postId,
      user_id: userId,
      body,
      media_url: mediaUrl,
      media_type: mediaType,
      parent_comment_id: parentId,
      check_in_id: checkInId,
    }).select("id").single();
    if (error) throw new Error(error.message);
    try {
      const { notifyPostComment } = await import("@/lib/notify.server");
      const kind = commentMediaKind(mediaUrl, mediaType);
      await notifyPostComment(data.postId, userId, (name) => ({
        ...commentPush(name, body, kind),
        url: `/home?post=${data.postId}&comments=1`,
        newUrl: activityOpenUrl({ kind: "comment", postId: data.postId, commentId: insertedComment.id, checkInId }),
      }));
    } catch (err) {
      console.warn("[comment] push failed", err);
    }
    return { ok: true };
  });

/** The comment's author or the check-in owner may delete it (RLS enforces the same); replies go with it. No one is notified. */
export const deletePostComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { commentId: string }) => ({ commentId: String(data.commentId) }))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await (context.supabase as any).from("post_comments").delete().eq("id", data.commentId).select("id");
    if (error || !rows?.length) throw new Error("Couldn't delete comment");
    return { ok: true };
  });

export const toggleCommentLike = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { commentId: string }) => data)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { requireInteraction } = await import('./safety.server');
    await requireInteraction(supabase, userId, 'post_comments', data.commentId);
    const { data: existing } = await (supabase as any)
      .from("comment_likes")
      .select("id")
      .eq("comment_id", data.commentId)
      .eq("user_id", userId)
      .maybeSingle();
    if (existing?.id) {
      const { error } = await (supabase as any).from("comment_likes").delete().eq("id", existing.id);
      if (error) throw new Error(error.message);
      return { liked: false };
    }
    const { error } = await (supabase as any)
      .from("comment_likes")
      .insert({ comment_id: data.commentId, user_id: userId });
    if (error) throw new Error(error.message);
    return { liked: true };
  });

export const getPostComments = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { postId: string; checkInId?: string | null; includeUnscoped?: boolean }) => data)
  .handler(async ({ data, context }): Promise<{ comments: PostComment[] }> => {
    const { supabase, userId } = context;
    const { requireActivePost } = await import("./crew-lifecycle.server");
    await requireActivePost(supabase, data.postId);
    const { blockedPairs } = await import('./safety.server');
    const blocked = await blockedPairs(supabase, userId);
    const { data: rawRows, error } = await (supabase as any)
      .from("post_comments")
      .select("id, post_id, check_in_id, user_id, body, media_url, media_type, created_at, parent_comment_id")
      .eq("post_id", data.postId)
      .order("created_at", { ascending: true });
    if (error) throw new Error(error.message);
    // New version: only this check-in's thread (unscoped rows belong to the day's first check-in).
    const scoped = data.checkInId
      ? ((rawRows ?? []) as { check_in_id: string | null }[]).filter((r) => r.check_in_id === data.checkInId || (data.includeUnscoped && !r.check_in_id))
      : (rawRows ?? []);
    const rows = visibleTo(scoped as unknown as { id: string; user_id: string }[], blocked, r => r.user_id);
    const ids = Array.from(new Set((rows ?? []).map((r: any) => r.user_id))) as string[];
    const { data: profs } = ids.length
      ? await supabase
          .from("profiles")
          .select("id, name, avatar_color, avatar_url")
          .in("id", ids)
      : { data: [] as any[] };
    const avatarPaths = (profs ?? [])
      .map((p: any) => p.avatar_url)
      .filter((p: string | null): p is string => !!p);
    const signedMap = await signAvatarThumbs(supabase as SupabaseClient, avatarPaths);
    const mediaPaths = Array.from(
      new Set(
        (rows ?? [])
          .map((r: any) => r.media_url)
          .filter((p: string | null): p is string => !!p && !p.startsWith("http")),
      ),
    ) as string[];
    const mediaSigned = await signFeedMedia(supabase as SupabaseClient, mediaPaths);
    const commentIds = (rows ?? []).map((r: any) => r.id) as string[];
    const { data: ownerRow } = await (supabase as any).from("daily_posts").select("user_id").eq("id", data.postId).maybeSingle();
    const ownsPost = ownerRow?.user_id === userId;
    const likeCounts = new Map<string, number>();
    const likedByMe = new Set<string>();
    if (commentIds.length) {
      const { data: likeRows } = await (supabase as any)
        .from("comment_likes")
        .select("comment_id, user_id")
        .in("comment_id", commentIds);
      (likeRows ?? []).forEach((l: any) => {
        likeCounts.set(l.comment_id, (likeCounts.get(l.comment_id) ?? 0) + 1);
        if (l.user_id === userId) likedByMe.add(l.comment_id);
      });
    }
    const profMap = new Map(
      (profs ?? []).map((p: any) => [
        p.id,
        {
          name: p.name ?? "Member",
          color: p.avatar_color ?? "#22C55E",
          avatarUrl: p.avatar_url ? signedMap.get(p.avatar_url) ?? null : null,
        },
      ] as const),
    );
    const comments: PostComment[] = (rows ?? []).map((r: any) => {
      const pr = profMap.get(r.user_id);
      const rawMedia: string | null = r.media_url ?? null;
      const mediaUrl = rawMedia
        ? rawMedia.startsWith("http")
          ? rawMedia
          : mediaSigned.get(rawMedia) ?? null
        : null;
      return {
        id: r.id,
        postId: r.post_id,
        userId: r.user_id,
        authorName: pr?.name ?? "Member",
        authorColor: pr?.color ?? "#22C55E",
        authorAvatarUrl: pr?.avatarUrl ?? null,
        body: r.body,
        mediaUrl,
        mediaKind: rawMedia ? (String(r.media_type ?? "").startsWith("video/") ? "video" : "image") : null,
        createdAt: r.created_at,
        isMine: r.user_id === userId,
        canDelete: r.user_id === userId || ownsPost,
        likeCount: likeCounts.get(r.id) ?? 0,
        likedByMe: likedByMe.has(r.id),
        parentCommentId: r.parent_comment_id ?? null,
      };
    });
    return { comments };
  });

export type CelebrationTeammate = {
  id: string;
  initial: string;
  checkedIn: boolean;
  /** Own today (their timezone) covered by a rest or freeze row, no check-in. */
  resting: boolean;
  avatarUrl: string | null;
  avatarColor: string | null;
};
/** A logged workout's numbers for the share card (only the poster's own session). */
export type CelebrationWorkout = {
  title: string;
  minutes: number;
  volume: number;
  unit: "lb" | "kg";
  sets: number;
  pr: { name: string; weight: number; unit: "lb" | "kg"; reps: number } | null;
};
export type CelebrationData = {
  /** The group these numbers are for (badges shown must come from this group too). */
  groupId?: string | null;
  streakCount: number;
  groupName: string;
  teammates: CelebrationTeammate[];
  /** This Mon–Sun week in the member's timezone, for the share card. */
  week?: { done: number; target: number; days: WeekDayState[] } | null;
  workout?: CelebrationWorkout | null;
  /** The crew is public (groups.is_public): the card shows a count, no faces. */
  isPublic?: boolean;
};

export const getCheckInCelebrationData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input?: { groupId?: string | null; workoutSessionId?: string | null }) => ({
    groupId: input?.groupId ?? null,
    workoutSessionId:
      typeof input?.workoutSessionId === "string" ? input.workoutSessionId.slice(0, 64) : null,
  }))
  .handler(async ({ context, data }): Promise<CelebrationData> => {
    const { supabase, userId } = context;
    const { groupId, timezone } = await getMyGroupAndTz(supabase, userId, data.groupId);
    if (!groupId) {
      return { groupId: null, streakCount: 1, groupName: "Your group", teammates: [] };
    }

    const today = localDateFor(timezone);

    const [{ data: recent }, { data: frozen }, { data: sessionRow }] = await Promise.all([
      supabase
        .from("check_ins")
        .select("checkin_date")
        .eq("user_id", userId)
        .eq("group_id", groupId)
        .lte("checkin_date", today)
        .order("checkin_date", { ascending: false })
        .limit(400),
      supabase
        .from("streak_freezes_used")
        .select("freeze_date")
        .eq("user_id", userId)
        .eq("group_id", groupId)
        .lte("freeze_date", today)
        .limit(400),
      data.workoutSessionId
        ? supabase
            .from("workout_sessions")
            .select("title, summary")
            .eq("id", data.workoutSessionId)
            .eq("user_id", userId)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    const checkInDays = new Set<string>((recent ?? []).map((r: any) => r.checkin_date as string));
    const coveredDays = new Set<string>((frozen ?? []).map((r: any) => r.freeze_date as string));
    // Same rule as Home, the profile and the badge award (src/lib/streak-rules.ts).
    const streak = Math.max(1, currentStreak(checkInDays, coveredDays, today));

    const workout = celebrationWorkout(sessionRow as { title?: string | null; summary?: unknown } | null);

    // Teammates' own today can be up to two days either side of yours.
    const dayBefore = addDaysIso(today, -2);
    const dayAfter = addDaysIso(today, 2);
    const [{ data: group }, { data: members }, { data: nearCheckIns }, { data: nearCoveredAll }, { data: splitRows }] = await Promise.all([
      supabase.from("groups").select("name, frequency, days_per_week, is_public, owner_id").eq("id", groupId).maybeSingle(),
      supabase.from("group_members").select("user_id, groups!inner(ended_at)").is("groups.ended_at", null).eq("group_id", groupId),
      supabase
        .rpc('crew_checkin_status')
        .select("user_id, checkin_date")
        .eq("group_id", groupId)
        .gte("checkin_date", dayBefore)
        .lte("checkin_date", dayAfter),
      supabase
        .from("streak_freezes_used")
        .select("user_id, freeze_date, kind")
        .eq("group_id", groupId)
        .gte("freeze_date", addDaysIso(dayBefore, -7))
        .lte("freeze_date", dayAfter),
      // Training weekdays only: a rest day in a teammate's split counts as a crew rest day.
      supabase.rpc("crew_split_days"),
    ]);
    const nearCovered = (nearCoveredAll ?? []).filter((f) => ((f as any).freeze_date as string) >= dayBefore);
    const splitRest = await import("./split-rest");
    const splitDaysBy = new Map<string, { days: number[]; startsOn: string }>();
    for (const r of (splitRows ?? []) as { user_id: string; days: number[] | null; starts_on: string }[]) if (r.days?.length) splitDaysBy.set(r.user_id, { days: r.days, startsOn: r.starts_on });
    const restDatesBy = new Map<string, string[]>();
    for (const f of nearCoveredAll ?? []) {
      if ((f as any).kind !== "rest") continue;
      const u = (f as any).user_id as string;
      restDatesBy.set(u, [...(restDatesBy.get(u) ?? []), (f as any).freeze_date as string]);
    }
    const checkInDatesBy = new Map<string, Set<string>>();
    for (const c of nearCheckIns ?? []) {
      const u = (c as any).user_id as string;
      if (!checkInDatesBy.has(u)) checkInDatesBy.set(u, new Set());
      checkInDatesBy.get(u)!.add((c as any).checkin_date as string);
    }
    const coveredBy = new Map<string, Set<string>>();
    for (const f of nearCovered ?? []) {
      const u = (f as any).user_id as string;
      if (!coveredBy.has(u)) coveredBy.set(u, new Set());
      coveredBy.get(u)!.add((f as any).freeze_date as string);
    }

    const memberIds = (members ?? []).filter(m => crewParticipant(group?.is_public === true, group?.owner_id, m.user_id)).map((m) => m.user_id as string);
    const { data: profs } = memberIds.length
      ? await supabase
          .from("profiles")
          .select("id, name, avatar_color, avatar_url, timezone")
          .in("id", memberIds)
      : { data: [] as any[] };
    const avatarPaths = (profs ?? [])
      .map((p: any) => p.avatar_url)
      .filter((p: string | null): p is string => !!p);
    const signedMap = await signAvatarThumbs(supabase as SupabaseClient, avatarPaths);
    // Each teammate is judged only by their own today (same rule as the Groups list and Home).
    const teammates: CelebrationTeammate[] = (profs ?? []).map((p: any) => {
      const ownToday = localDateIn(p.timezone || "UTC");
      const base = memberOwnToday({
        ownToday,
        checkInDates: checkInDatesBy.get(p.id),
        coveredDates: coveredBy.get(p.id),
        workingOut: false,
      });
      const bySplit = splitRest.splitRestCovers({
        split: splitDaysBy.get(p.id), today: ownToday, checkedIn: base.status === "done", covered: base.resting,
        allowance: restAllowance((group ?? {}) as { frequency?: string | null; days_per_week?: number | null }),
        restUsedThisWeek: splitRest.restUsedInWeek(restDatesBy.get(p.id) ?? [], weekStartIso(ownToday), weekEndIso(ownToday)),
      });
      const own = { status: base.status, resting: base.resting || bySplit };
      return {
        id: p.id,
        initial: (p.name ?? "?").trim().charAt(0).toUpperCase() || "•",
        checkedIn: own.status === "done",
        resting: own.resting,
        avatarUrl: p.avatar_url ? signedMap.get(p.avatar_url) ?? null : null,
        avatarColor: p.avatar_color ?? null,
      };
    });


    const week = group
      ? {
          done: weekCounts(checkInDays, today).thisWeek,
          target: weeklyTarget(group as { frequency?: string | null; days_per_week?: number | null }),
          days: weekDayStates(weekStartIso(today), checkInDays, coveredDays).map((d) => d.state),
        }
      : null;

    return {
      groupId,
      streakCount: streak,
      groupName: group?.name ?? "Your group",
      teammates,
      week,
      workout,
      isPublic: (group as { is_public?: boolean } | null)?.is_public === true,
    };
  });

function celebrationWorkout(row: { title?: string | null; summary?: unknown } | null): CelebrationWorkout | null {
  const sum = row?.summary as Partial<import("./lifts.functions").WorkoutSummary> | null | undefined;
  if (!row || !sum) return null;
  const unit = sum.unit === "kg" ? "kg" : "lb";
  const prs = Array.isArray(sum.prs) ? sum.prs : [];
  // The heaviest personal best leads the card.
  const top = [...prs].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))[0];
  return {
    title: (row.title ?? "").trim() || "Workout",
    minutes: Math.max(0, Math.round(Number(sum.minutes) || 0)),
    volume: Math.max(0, Math.round(Number(sum.volume) || 0)),
    unit,
    sets: Math.max(0, Math.round(Number(sum.sets) || 0)),
    pr: top ? { name: top.name, weight: top.weight, unit: top.unit === "kg" ? "kg" : "lb", reps: top.reps } : null,
  };
}


/** Everything the Share your win screen needs for one of the member's own past check-ins. */
export type CheckInShareData = {
  groupId: string;
  crewName: string;
  activityLabel: string | null;
  /** Streak and week as of the post's own date, not today. */
  streak: number;
  week: { done: number; target: number; days: WeekDayState[] };
  workout: CelebrationWorkout | null;
  /** Full-size media, signed for a few minutes; null when the check-in has none. */
  media: { url: string; kind: ShareMediaKind } | null;
};

export const getCheckInShareData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { checkInId: string }) => ({
    checkInId: String(input?.checkInId ?? "").replace(/^c-/, "").slice(0, 64),
  }))
  .handler(async ({ context, data }): Promise<CheckInShareData> => {
    const { supabase, userId } = context;
    // Own check-ins only: another member's video never leaves Pactara.
    const { data: ci } = await supabase
      .from("check_ins")
      .select("id, user_id, group_id, checkin_date, activity, photo_url")
      .eq("id", data.checkInId)
      .eq("user_id", userId)
      .maybeSingle();
    if (!ci || !ci.group_id) throw new Error("You can only share your own check-ins.");
    const groupId = ci.group_id as string;
    const date = ci.checkin_date as string;

    const [{ data: days }, { data: frozen }, { data: group }, { data: session }] = await Promise.all([
      supabase
        .from("check_ins")
        .select("checkin_date")
        .eq("user_id", userId)
        .eq("group_id", groupId)
        .lte("checkin_date", date)
        .order("checkin_date", { ascending: false })
        .limit(400),
      supabase
        .from("streak_freezes_used")
        .select("freeze_date")
        .eq("user_id", userId)
        .eq("group_id", groupId)
        .lte("freeze_date", date)
        .limit(400),
      supabase.from("groups").select("name, frequency, days_per_week").eq("id", groupId).maybeSingle(),
      supabase
        .from("workout_sessions")
        .select("title, summary")
        .eq("user_id", userId)
        .contains("check_in_ids", [ci.id as string])
        .limit(1)
        .maybeSingle(),
    ]);

    const numbers = postShareNumbers({
      checkInDates: (days ?? []).map((r: any) => r.checkin_date as string),
      coveredDates: (frozen ?? []).map((r: any) => r.freeze_date as string),
      date,
      target: weeklyTarget((group ?? {}) as { frequency?: string | null; days_per_week?: number | null }),
    });

    const path = (ci.photo_url as string | null) ?? null;
    const kind = shareMediaKind(path);
    let media: CheckInShareData["media"] = null;
    if (path && kind) {
      if (path.startsWith("http")) media = { url: path, kind };
      else {
        const { data: signed } = await supabase.storage.from("chat-photos").createSignedUrl(path, 900);
        if (signed?.signedUrl) media = { url: signed.signedUrl, kind };
      }
    }

    return {
      groupId,
      crewName: (group?.name as string | undefined) ?? "Your crew",
      activityLabel: activityLabelFor(ci.activity as string | null),
      streak: numbers.streak,
      week: numbers.week,
      workout: celebrationWorkout(session as { title?: string | null; summary?: unknown } | null),
      media,
    };
  });

/** Check-in pushes are muted in public crews (see public-crew.ts). */
class PublicCrewMuted extends Error {}
