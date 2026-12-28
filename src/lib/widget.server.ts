import { latestPlanCompletion } from "./plan-completion-view";
import type { SupabaseClient } from "@supabase/supabase-js";
import { localDateFor } from "@/lib/daily-posts.functions";
import { localDayBounds } from "@/lib/local-day-bounds";
import { addDaysIso, bestStreak, currentStreak, groupStreak, localDateIn } from "@/lib/streak-rules";
import { personalKeptDays, withCarriedOver } from "@/lib/personal-streak";
import { trainingDaysOrDefault, weekdayIndex } from "@/lib/new-plan-view";
import { signAvatarThumbs } from "@/lib/media-urls";
import { canSeeNutrition } from "@/lib/meals";
import { memberMealContent } from "@/lib/quiz/member-meals.server";
import { trialOver, trialStart } from "@/lib/trial";
import { dayEntries, planToday } from "@/lib/meal-plans/plan-view";
import { bearerWidgetToken, hashWidgetToken, newWidgetToken, shouldTouchToken } from "@/lib/widget-token";
import { WIDGET_DEFAULT_REMINDER, type WidgetCrew, type WidgetInputs } from "@/lib/widget-state";
import { pactPhase } from "@/lib/pact-cycle";
import { crewParticipant } from "./public-crew";

/** Same window as Home's crew status; a session older than this was abandoned. */
const RUNNING_TTL_MS = 4 * 60 * 60 * 1000;
const LOOKBACK_DAYS = 120;
const COMPLETED_PLAN_DAYS = 14;

export class WidgetAuthError extends Error {}

/** Issue a new token for a signed-in new-version member; only its hash is stored. */
export async function issueWidgetTokenFor(admin: SupabaseClient, userId: string): Promise<string> {
  const { data: prof } = await admin.from("profiles").select("app_version, new_version_enabled").eq("id", userId).maybeSingle();
  if (!prof || prof.app_version !== "new" || !prof.new_version_enabled) throw new Error("The widget is only in the new version");
  const token = newWidgetToken();
  const { error } = await admin.from("widget_tokens").insert({ user_id: userId, token_hash: await hashWidgetToken(token) });
  if (error) throw new Error("Could not set up the widget");
  return token;
}

/** The member a Bearer widget token belongs to; throws WidgetAuthError when missing, unknown or revoked. */
export async function widgetUser(admin: SupabaseClient, authorization: string | null): Promise<{ userId: string; tokenId: string }> {
  const token = bearerWidgetToken(authorization);
  if (!token) throw new WidgetAuthError("Missing token");
  const { data } = await admin.from("widget_tokens").select("id, user_id, revoked_at, last_used_at").eq("token_hash", await hashWidgetToken(token)).maybeSingle();
  if (!data || data.revoked_at) throw new WidgetAuthError("Unknown token");
  const { data: prof } = await admin.from("profiles").select("app_version, new_version_enabled").eq("id", data.user_id).maybeSingle();
  if (!prof || prof.app_version !== "new" || !prof.new_version_enabled) throw new WidgetAuthError("Not on the new version");
  if (shouldTouchToken(data.last_used_at as string | null, new Date())) {
    await admin.from("widget_tokens").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  }
  return { userId: data.user_id as string, tokenId: data.id as string };
}

/** Revoke the token presented (sign-out); succeeds quietly when it is already gone. */
export async function revokeWidgetToken(admin: SupabaseClient, authorization: string | null): Promise<void> {
  const token = bearerWidgetToken(authorization);
  if (!token) throw new WidgetAuthError("Missing token");
  await admin.from("widget_tokens").update({ revoked_at: new Date().toISOString() }).eq("token_hash", await hashWidgetToken(token)).is("revoked_at", null);
}

const firstName = (name: string | null | undefined) => ((name ?? "").trim().split(/\s+/)[0] || "Member");

/** Everything the pure widget rules need, read with the service client and scoped to this member. */
export async function loadWidgetInputs(admin: SupabaseClient, userId: string, selectedCrewId: string | null, now = new Date()): Promise<WidgetInputs> {
  const [profRes, prefsRes, subRes, membershipsRes, runningRes, plansRes, mealRes, quizRes] = await Promise.all([
    admin.from("profiles").select("timezone, created_at, birthday").eq("id", userId).maybeSingle(),
    admin.from("notification_preferences").select("daily_reminder_enabled, daily_reminder_time").eq("user_id", userId).maybeSingle(),
    admin.from("subscriptions").select("is_active, expires_at").eq("user_id", userId).maybeSingle(),
    admin.from("group_members").select("group_id, joined_at, groups!inner(id, name, owner_id, ended_at, start_date, duration_days, created_at, frequency, days_per_week, is_public, kind)").eq("user_id", userId),
    admin.from("workout_sessions").select("started_at, title").eq("user_id", userId).eq("status", "active")
      .gte("started_at", new Date(now.getTime() - RUNNING_TTL_MS).toISOString()).order("started_at", { ascending: false }).limit(1),
    admin.from("user_plans").select("id, plan_id, status, current_week, next_day, paused_at, completed_at, training_days, starts_on, plans(slug, name, weeks, days_per_week, minutes)")
      .eq("user_id", userId).order("created_at", { ascending: false }).limit(10),
    admin.from("member_meal_plans").select("plan_slug, started_on, updated_at").eq("user_id", userId).maybeSingle(),
    admin.from("quiz_signups").select("app_opened_at").eq("user_id", userId).maybeSingle(),
  ]);
  if (profRes.error || membershipsRes.error) throw new Error("Could not load the widget");

  const timezone = (profRes.data?.timezone as string | null) || "UTC";
  const today = localDateFor(timezone, now);
  const createdAt = profRes.data?.created_at ? new Date(profRes.data.created_at as string).getTime() : now.getTime();
  const sub = subRes.data;
  const subscribed = !!sub?.is_active && (!sub.expires_at || new Date(sub.expires_at as string).getTime() > now.getTime());
  const membershipLapsed = !subscribed && trialOver(trialStart(createdAt, quizRes.data, now.getTime()), now.getTime());
  const prefs = prefsRes.data;
  const reminderTime = prefs?.daily_reminder_enabled && prefs.daily_reminder_time ? String(prefs.daily_reminder_time).slice(0, 5) : WIDGET_DEFAULT_REMINDER;

  type G = { id: string; name: string; is_public: boolean; owner_id: string; ended_at: string | null; start_date: string | null; duration_days: number | null; created_at: string; frequency: string | null; days_per_week: number | null };
  const memberships = (membershipsRes.data ?? []).map((m) => ({ joinedAt: m.joined_at as string, group: (m as unknown as { groups: G }).groups }));
  const active = memberships.filter((m) => {
    if (m.group.ended_at !== null) return false;
    const start = m.group.start_date ?? localDateIn(timezone, new Date(m.group.created_at));
    return pactPhase(today, start, m.group.duration_days ?? 30) !== "over";
  }).sort((a, b) => b.joinedAt.localeCompare(a.joinedAt));
  const ended = memberships.filter((m) => m.group.ended_at !== null).sort((a, b) => (b.group.ended_at ?? "").localeCompare(a.group.ended_at ?? ""));
  const activeIds = active.map((m) => m.group.id);
  const safeIds = activeIds.length ? activeIds : ["00000000-0000-0000-0000-000000000000"];
  const since = addDaysIso(today, -LOOKBACK_DAYS);

  const [rosterRes, checkInsRes, freezesRes, myAllRes, partnersRes, blockedRes] = await Promise.all([
    admin.from("group_members").select("group_id, user_id, joined_at").in("group_id", safeIds),
    admin.from("check_ins").select("user_id, group_id, checkin_date, created_at").in("group_id", safeIds).gte("checkin_date", since).lte("checkin_date", addDaysIso(today, 1)).limit(20000),
    admin.from("streak_freezes_used").select("user_id, group_id, freeze_date").in("group_id", safeIds).gte("freeze_date", since).lte("freeze_date", addDaysIso(today, 1)).limit(20000),
    admin.from("check_ins").select("checkin_date").eq("user_id", userId).limit(1),
    admin.from("partnerships").select("group_id, user_1_id, user_2_id").in("group_id", safeIds).is("ended_at", null),
    admin.rpc("safety_blocked_pairs", { _user_id: userId }),
  ]);
  const blocked = new Set(((blockedRes.data ?? []) as { user_id: string }[]).map((r) => r.user_id));
  const roster = (rosterRes.data ?? []).filter((r) => r.user_id === userId || !blocked.has(r.user_id as string));
  const memberIds = [...new Set(roster.map((r) => r.user_id as string))];
  const { data: people } = await admin.from("profiles").select("id, name, avatar_url, avatar_color, timezone").in("id", memberIds.length ? memberIds : [userId]);
  const byId = new Map((people ?? []).map((p) => [p.id as string, p]));
  const avatarUrls = await signAvatarThumbs(admin, (people ?? []).map((p) => p.avatar_url as string | null), 96);

  const key = (g: string, u: string) => `${g}:${u}`;
  const checks = new Map<string, Set<string>>();
  const firstAt = new Map<string, string>();
  const covers = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, d: string) => { let s = m.get(k); if (!s) m.set(k, (s = new Set())); s.add(d); };
  for (const c of checkInsRes.data ?? []) {
    const k = key(c.group_id as string, c.user_id as string);
    add(checks, k, c.checkin_date as string);
    const dk = `${k}:${c.checkin_date}`;
    const prev = firstAt.get(dk);
    if (!prev || (c.created_at as string) < prev) firstAt.set(dk, c.created_at as string);
  }
  for (const f of freezesRes.data ?? []) add(covers, key(f.group_id as string, f.user_id as string), f.freeze_date as string);

  const partnerOf = new Map<string, string>();
  for (const p of partnersRes.data ?? []) {
    const other = p.user_1_id === userId ? p.user_2_id : p.user_2_id === userId ? p.user_1_id : null;
    if (p.group_id && other) partnerOf.set(p.group_id as string, other as string);
  }

  const crews: WidgetCrew[] = active.map(({ group }) => {
    const rows = roster.filter((r) => r.group_id === group.id && crewParticipant(group.is_public, group.owner_id, r.user_id));
    const members = rows.map((r) => {
      const uid = r.user_id as string;
      const p = byId.get(uid);
      const tz = (p?.timezone as string | null) || timezone;
      const theirToday = localDateIn(tz, now);
      const k = key(group.id, uid);
      const isIn = checks.get(k)?.has(theirToday) ?? false;
      return {
        userId: uid,
        firstName: firstName(p?.name as string | null),
        avatarUrl: p?.avatar_url ? avatarUrls.get(p.avatar_url as string) ?? null : null,
        color: (p?.avatar_color as string | null) ?? "#7C3AED",
        isYou: uid === userId,
        in: isIn,
        covered: !isIn && (covers.get(k)?.has(theirToday) ?? false),
        inAt: isIn ? firstAt.get(`${k}:${theirToday}`) ?? null : null,
      };
    }).sort((a, b) => Number(b.isYou) - Number(a.isYou));
    const partner = partnerOf.get(group.id);
    const streak = (group as { is_public?: boolean }).is_public ? 0 : groupStreak(rows.map((r) => {
      const uid = r.user_id as string;
      const tz = (byId.get(uid)?.timezone as string | null) || timezone;
      const k = key(group.id, uid);
      return { joinedOn: localDateIn(tz, new Date(r.joined_at as string)), checkIns: new Set(checks.get(k) ?? []), kept: new Set([...(checks.get(k) ?? []), ...(covers.get(k) ?? [])]) };
    }), today, LOOKBACK_DAYS);
    return {
      id: group.id,
      name: partner ? firstName(byId.get(partner)?.name as string | null) : group.name,
      members,
      groupStreak: streak,
      kind: (group as { kind?: string | null }).kind ?? null,
      isPublic: (group as { is_public?: boolean }).is_public === true,
    };
  });

  const crew = crews.find((c) => c.id === selectedCrewId) ?? crews[0] ?? null;
  const mineIn = (gid: string) => new Set([...(checks.get(key(gid, userId)) ?? []), ...(covers.get(key(gid, userId)) ?? [])]);
  // Personal ("Just me") streak: shown with no crew, and carried over into the crew's number.
  const { data: soloRows } = await admin.from("check_ins").select("checkin_date").eq("user_id", userId).is("group_id", null).limit(5000);
  const soloDates = ((soloRows ?? []) as { checkin_date: string }[]).map((r) => r.checkin_date);
  const keptForStreak = crew ? withCarriedOver(mineIn(crew.id), soloDates, today) : personalKeptDays(soloDates, today);
  // Only real check-ins (this crew's or carried-over personal ones) can start a streak.
  const realForStreak = new Set<string>([...(crew ? checks.get(key(crew.id, userId)) ?? [] : []), ...soloDates]);
  const allMine = new Set<string>();
  for (const id of activeIds) for (const d of checks.get(key(id, userId)) ?? []) allMine.add(d);
  if (!crew) for (const d of soloDates) allMine.add(d);
  const checkedInToday = allMine.has(today);
  const todayTimes = activeIds.map((id) => firstAt.get(`${key(id, userId)}:${today}`)).filter((t): t is string => !!t).sort();

  // Workout logged today with no post yet.
  const { start, end } = localDayBounds(timezone, today);
  let workoutDoneNotCheckedIn = false;
  if (!checkedInToday) {
    const { data: logged } = await admin.from("workout_sessions").select("check_in_ids").eq("user_id", userId)
      .gte("logged_at", start).lt("logged_at", end).not("logged_at", "is", null).limit(10);
    workoutDoneNotCheckedIn = (logged ?? []).some((s) => ((s.check_in_ids as string[] | null) ?? []).length === 0);
  }

  // Workout plan.
  type PlanRow = { id: string; plan_id: string; status: string; current_week: number; next_day: number; paused_at: string | null; completed_at: string | null; training_days: number[] | null; starts_on: string | null; plans: { slug: string; name: string; weeks: number; days_per_week: number; minutes: string } | null };
  const runs = (plansRes.data ?? []) as unknown as PlanRow[];
  const run = runs.find((r) => r.status === "active" && r.plans);
  let plan: WidgetInputs["plan"] = null;
  if (run?.plans) {
    const [{ data: days }, { data: logs, error: logsError }] = await Promise.all([
      admin.from("plan_days").select("day_number, week_number, title, minutes, moves").eq("plan_id", run.plan_id),
      admin.from("plan_workout_logs").select("user_plan_id, week, day_number, completed_at, check_in_id").eq("user_plan_id", run.id).gte("completed_at", start).lt("completed_at", end),
    ]);
    if (logsError) throw new Error("Could not load plan completion");
    const finished = latestPlanCompletion(logs ?? [], run.id);
    const position = finished && !runningRes.data?.length ? finished : { week: run.current_week, day: run.next_day };
    const pick = (d: number, w: number) => (days ?? []).find((x) => x.day_number === d && x.week_number === w) ?? (days ?? []).find((x) => x.day_number === d && x.week_number === null);
    const day = pick(position.day, position.week);
    const nextDay = pick(run.next_day, run.current_week);
    if (day) {
      const training = trainingDaysOrDefault(run.training_days, run.plans.days_per_week);
      const notStarted = !!run.starts_on && today < run.starts_on;
      const minutes = (day.minutes as string | null) ?? run.plans.minutes;
      plan = {
        slug: run.plans.slug,
        name: run.plans.name,
        week: position.week,
        day: position.day,
        title: day.title as string,
        minutes,
        moveCount: Array.isArray(day.moves) ? (day.moves as unknown[]).length : 0,
        paused: !!run.paused_at,
        restToday: notStarted || !training.includes(weekdayIndex(today)),
        tomorrow: { title: (nextDay?.title ?? day.title) as string, minutes: (nextDay?.minutes as string | null) ?? run.plans.minutes },
      };
    }
  }
  const done = !run ? runs.find((r) => r.status === "completed" && r.plans && r.completed_at && now.getTime() - new Date(r.completed_at).getTime() < COMPLETED_PLAN_DAYS * 86_400_000) : undefined;
  const completedPlan = done?.plans ? { slug: done.plans.slug, name: done.plans.name, weeks: done.plans.weeks } : null;

  // Meal plan.
  let meal: WidgetInputs["meal"] = null;
  const mine = mealRes.data;
  const content = await memberMealContent(admin, userId, mine);
  if (mine && content) {
    const { week, day } = planToday(mine.started_on as string, today, content.weeks);
    const entries = dayEntries(content, week, day);
    const { data: eatenRows } = await admin.from("meal_plan_eaten").select("slot").eq("user_id", userId).eq("plan_slug", content.slug).eq("eaten_on", today);
    const eaten = new Set((eatenRows ?? []).map((r) => r.slot as string));
    const nutrition = canSeeNutrition(profRes.data?.birthday as string | null);
    const recipe = (slug: string | null) => (slug ? content.recipes.find((r) => r.slug === slug) : undefined);
    const next = entries.find((e) => !eaten.has(e.slot));
    const nextRecipe = next ? recipe(next.recipe_slug) : undefined;
    const proteinLeft = nutrition ? entries.filter((e) => !eaten.has(e.slot)).reduce((sum, e) => sum + (recipe(e.recipe_slug)?.protein_g ?? 1), 0) : null;
    meal = {
      slug: content.slug,
      name: content.name,
      eaten: entries.filter((e) => eaten.has(e.slot)).length,
      total: entries.length,
      next: next ? { slot: next.slot, ...(next.sitting ? { sitting: next.sitting } : {}), label: next.label, kcal: nutrition ? nextRecipe?.kcal ?? 80 : null, protein: nutrition ? nextRecipe?.protein_g ?? 1 : null } : null,
      proteinLeft,
    };
  }

  const running = runningRes.data?.[0];
  return {
    now,
    today,
    timezone,
    reminderTime,
    membershipLapsed,
    running: running ? { startedAt: running.started_at as string, title: (running.title as string | null) || plan?.title || "Your workout" } : null,
    crews,
    selectedCrewId: crew?.id ?? null,
    endedCrew: ended[0] ? { name: ended[0].group.name } : null,
    checkedInToday,
    checkedInAt: todayTimes[0] ?? null,
    streak: currentStreak(realForStreak, keptForStreak, today),
    bestStreak: bestStreak(realForStreak, keptForStreak),
    everCheckedIn: (myAllRes.data ?? []).length > 0,
    workoutDoneNotCheckedIn,
    plan,
    completedPlan,
    meal,
  };
}

/** "Ate it" from the widget: only today's next slot of the member's own current meal plan, through the app's setEaten. */
export async function widgetMealEaten(admin: SupabaseClient, userId: string, input: { slug: string; slot: string; eatenOn: string }): Promise<{ ok: true }> {
  const [{ data: prof }, { data: mine }] = await Promise.all([
    admin.from("profiles").select("timezone").eq("id", userId).maybeSingle(),
    admin.from("member_meal_plans").select("plan_slug, started_on, updated_at").eq("user_id", userId).maybeSingle(),
  ]);
  const today = localDateFor((prof?.timezone as string | null) || "UTC");
  if (!mine || mine.plan_slug !== input.slug) throw new Error("That meal plan isn't yours");
  // A tap that lands just after midnight still counts for the day it was shown (yesterday at most).
  if (input.eatenOn !== today && input.eatenOn !== addDaysIso(today, -1)) throw new Error("That day has passed");
  const content = await memberMealContent(admin, userId, mine);
  if (!content) throw new Error("Meal plan not found");
  const { week, day } = planToday(mine.started_on as string, input.eatenOn, content.weeks);
  if (!dayEntries(content, week, day).some((e) => e.slot === input.slot)) throw new Error("That meal isn't on today's plan");
  const { setEaten } = await import("@/lib/meal-plans/meal-plan-page.server");
  return setEaten({ supabase: admin, userId }, input.slug, input.eatenOn, input.slot as never, true);
}
