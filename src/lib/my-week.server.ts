import type { SupabaseClient } from "@supabase/supabase-js";
import { savedSplitFrom } from "./daily-workout.server";
import { memberMealContent } from "./quiz/member-meals.server";
import { loadFirstRound } from "./quiz/first-round.server";
import { loadEaten } from "./meal-plans/meal-plan-page.server";
import { addDays, dayEntries, planToday } from "./meal-plans/plan-view";
import { recipePhotoUrl } from "./meal-plans/recipe-photos";
import type { MealSlot } from "./meal-plans/types";
import { loadPlanAnswers } from "./plan-answers.server";
import type { Experience } from "./plan-quiz";
import { isSplitGoal, type SetupWant } from "./plan-setup";
import { SLOT_LABEL, type SetupAnswers } from "./plan-setup-flow";
import { localDateIn } from "./streak-rules";
import { firstRoundDay, isSplitPart, slotAhead, splitWeek, type SavedSplit } from "./training-split";
import { clampWeek, firstShownDay, landingDates, mealRealStart, nextWorkout, weekDates, weekDays, weekLimits, type WeekMeal, type WeekSource, type WeekSpan } from "./week-plan";
import type { WeekData, WeekItem, WeekNext } from "./week-view";
import { advancePlan, type EquipmentKey, type PlanGoal, type PlanMove } from "./workout-plans";

type Ctx = { supabase: SupabaseClient; userId: string };
export type MyWeek = WeekData & {
  limits: { first: string; last: string };
  firstName: string;
  teen: boolean;
  /** Their saved answers, in the shape the setup screens read (for Change plan). */
  answers: SetupAnswers;
  plan: { slug: string; name: string; userPlanId: string } | null;
  mealPlan: { slug: string; name: string } | null;
};

/** Training weekdays for a plan started without a schedule: spread over the week. */
const DEFAULT_DAYS: Record<number, number[]> = { 1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
const GOAL_FROM_MEAL: Record<string, PlanGoal> = { "build-muscle": "muscle", "lose-fat": "fat_loss", "eat-healthier": "beginner", "fuel-training": "run" };

function splitSource(saved: SavedSplit, today: string, logs: { local_date: string; part: string; minutes: number | null }[], active: Set<string>): WeekSource<WeekItem> | null {
  const slots = splitWeek(saved.split, saved.days);
  if (!slots?.length) return null;
  const at = (i: number) => slotAhead(saved, slots, i);
  const itemOf = ({ rest: _, ...d }: ReturnType<typeof at>, doneMinutes: number | null): WeekItem => ({ kind: "split", ...d, doneMinutes });
  const done = new Map<string, WeekItem>();
  // Which of the first round's workouts the oldest loaded row is.
  let k = Math.max(0, (saved.first?.done ?? 0) - logs.filter((l) => l.local_date >= saved.startsOn).length);
  for (const l of logs) {
    if (!isSplitPart(l.part)) continue;
    const plain = { weekday: 0, part: l.part, abs: false, calves: false, calfSets: 0 };
    // A finished workout of the saved first round shows as it was.
    done.set(l.local_date, itemOf(firstRoundDay(l.local_date >= saved.startsOn && k < slots.length ? saved.first : undefined, k, plain), l.minutes));
    if (l.local_date >= saved.startsOn) k += 1;
  }
  // A workout counted before the history existed still shows on its day.
  if (saved.lastDoneOn && !done.has(saved.lastDoneOn)) done.set(saved.lastDoneOn, itemOf(at(-1), null));
  return {
    today, startsOn: saved.startsOn, trainingDays: saved.days, done, active,
    upcoming: (i) => itemOf(at(i), null),
  };
}

type PlanDayRow = { day_number: number; week_number: number | null; title: string; minutes: string | null; moves: PlanMove[] | null };
function planItem(days: PlanDayRow[], planMinutes: string | null, week: number, day: number): WeekItem | null {
  // A week-specific day wins over the every-week one, like the plan page.
  const row = days.find((d) => d.day_number === day && d.week_number === week) ?? days.find((d) => d.day_number === day && d.week_number === null);
  if (!row) return null;
  return { kind: "plan", title: row.title, week, day, minutes: row.minutes ?? planMinutes, doneMinutes: null, moves: (row.moves ?? []).map((m) => ({ exerciseId: m.exercise_id ?? null, name: m.name, dose: m.dose })) };
}

/**
 * The first day the week shows (firstShownDay): the day they really started,
 * in the week they started. What "really started" is read from:
 *  - a split: the day its row was first written (`created_at`; `starts_on` moves when days or the split change);
 *  - a ready-made plan: `starts_on`, or the day the run was started; earlier runs count until the day they ended;
 *  - meals: the day the meal plan row was written (`updated_at`), since `started_on` is always that week's Monday.
 * Finished workouts and ticked meals are only looked up when the week could be cut short.
 */
async function firstDayOf(ctx: Ctx, weekStart: string, timezone: string, o: { split: { created_at?: string | null; starts_on: string } | null; meal: { started_on: string; updated_at?: string | null } | null }): Promise<string> {
  const db = ctx.supabase;
  const local = (at: string | null | undefined) => (at ? localDateIn(timezone, new Date(at)) : null);
  const runs = await db.from("user_plans").select("id, status, starts_on, started_at, completed_at, updated_at").eq("user_id", ctx.userId).order("started_at", { ascending: false }).limit(200);
  // Without the runs the start can't be known: keep the whole week rather than hide days.
  if (runs.error) return weekStart;
  const spans: WeekSpan[] = [];
  for (const r of (runs.data ?? []) as { id: string; status: string; starts_on: string | null; started_at: string; completed_at: string | null; updated_at: string }[]) {
    const from = r.starts_on ?? local(r.started_at);
    if (from) spans.push({ from, to: r.status === "active" ? null : local(r.completed_at ?? r.updated_at) });
  }
  if (o.split) { const made = local(o.split.created_at); spans.push({ from: made && made < o.split.starts_on ? made : o.split.starts_on, to: null }); }
  if (o.meal) spans.push({ from: mealRealStart(o.meal.started_on, local(o.meal.updated_at)), to: null });
  if (firstShownDay(weekStart, { spans, finished: [] }) === weekStart) return weekStart;

  const end = addDays(weekStart, 6);
  const runIds = ((runs.data ?? []) as { id: string }[]).map((r) => r.id);
  const [splitLogs, planLogs, ticks] = await Promise.all([
    db.from("split_workout_logs").select("local_date").eq("user_id", ctx.userId).gte("local_date", weekStart).lte("local_date", end).order("local_date").limit(1),
    // A day either side covers every timezone; the local date decides.
    runIds.length ? db.from("plan_workout_logs").select("completed_at").in("user_plan_id", runIds).gte("completed_at", `${addDays(weekStart, -1)}T00:00:00Z`).lte("completed_at", `${addDays(end, 2)}T00:00:00Z`).order("completed_at").limit(50) : Promise.resolve({ data: [], error: null }),
    db.from("meal_plan_eaten").select("eaten_on").eq("user_id", ctx.userId).gte("eaten_on", weekStart).lte("eaten_on", end).order("eaten_on").limit(1),
  ]);
  if (splitLogs.error || planLogs.error || ticks.error) return weekStart;
  const finished = [
    ...((splitLogs.data ?? []) as { local_date: string }[]).map((r) => r.local_date),
    ...((planLogs.data ?? []) as { completed_at: string }[]).map((r) => localDateIn(timezone, new Date(r.completed_at))),
    ...((ticks.data ?? []) as { eaten_on: string }[]).map((r) => r.eaten_on),
  ];
  return firstShownDay(weekStart, { spans, finished });
}

/** The Your week page: one week of the member's workouts and meals as they really went or will go (Monday to Sunday; from their first day in the week they started). */
export async function loadMyWeek(ctx: Ctx, today: string, week?: string | null): Promise<MyWeek> {
  const db = ctx.supabase;
  const [{ answers: saved, teen }, profile, planRes, splitRow, setupRes, mealRes, firstLog] = await Promise.all([
    loadPlanAnswers(ctx),
    db.from("profiles").select("name, timezone").eq("id", ctx.userId).maybeSingle(),
    db.from("user_plans").select("id, plan_id, training_days, starts_on, started_at, current_week, next_day, plans(slug, name, goal, weeks, days_per_week, minutes)").eq("user_id", ctx.userId).eq("status", "active").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("training_splits").select("split, days, starts_on, position, last_done_on, created_at").eq("user_id", ctx.userId).maybeSingle(),
    db.from("match_setups").select("minutes").eq("user_id", ctx.userId).maybeSingle(),
    db.from("member_meal_plans").select("plan_slug, started_on, updated_at").eq("user_id", ctx.userId).maybeSingle(),
    db.from("split_workout_logs").select("local_date").eq("user_id", ctx.userId).order("local_date").limit(1),
  ]);
  if (planRes.error || splitRow.error || mealRes.error) throw new Error("Could not load your week");
  const timezone = (profile.data?.timezone as string | null | undefined) || "UTC";
  const run = planRes.data;
  const plan = run ? (run.plans as unknown as { slug: string; name: string; goal: PlanGoal; weeks: number; days_per_week: number; minutes: string | null } | null) : null;
  const row = run && plan ? null : savedSplitFrom(splitRow.data);
  const [first, content] = await Promise.all([row ? loadFirstRound(db, ctx.userId, row) : null, memberMealContent(db, ctx.userId, mealRes.data)]);
  const split = row && first ? { ...row, first } : row;
  const mealStart = mealRes.data && content ? (mealRes.data.started_on as string) : null;
  const planStart = run && plan ? ((run.starts_on as string | null) ?? localDateIn(timezone, new Date(run.started_at as string))) : null;

  // Everything from the earliest day that can matter: the shown week, or the run of missed days before today.
  const loadFrom = (w: string) => (w < addDays(today, -7) ? w : addDays(today, -7));
  const horizon = addDays(today, 42);

  let source: WeekSource<WeekItem> | null = null;
  let planEnd: string | null = null;
  let kind: "split" | "plan" | null = null;
  const limitsFor = (ends: (string | null)[]) => weekLimits({ today, starts: [split?.startsOn, (firstLog.data?.[0]?.local_date as string | undefined) ?? null, planStart, mealStart], ends });
  // The week isn't known until the limits are; the limits need the plan's end, which needs the plan's days.
  let planDays: PlanDayRow[] = [];
  if (run && plan) {
    const daysRes = await db.from("plan_days").select("day_number, week_number, title, minutes, moves").eq("plan_id", run.plan_id as string).order("day_number");
    if (daysRes.error) throw new Error("Could not load your week");
    planDays = (daysRes.data ?? []) as unknown as PlanDayRow[];
  }
  const preLimits = limitsFor([null]);
  const from = loadFrom(clampWeek(week ?? today, preLimits));
  const activeRes = await db.from("check_ins").select("checkin_date").eq("user_id", ctx.userId).gte("checkin_date", from).lte("checkin_date", today).limit(1000);
  const active = new Set(((activeRes.data ?? []) as { checkin_date: string }[]).map((r) => r.checkin_date));

  if (run && plan) {
    const logsRes = await db.from("plan_workout_logs").select("week, day_number, completed_at").eq("user_plan_id", run.id as string).order("completed_at");
    if (logsRes.error) throw new Error("Could not load your week");
    const done = new Map<string, WeekItem>();
    for (const l of (logsRes.data ?? []) as { week: number; day_number: number; completed_at: string }[]) {
      const item = planItem(planDays, plan.minutes, l.week, l.day_number);
      if (item) done.set(localDateIn(timezone, new Date(l.completed_at)), item);
    }
    const shape = { weeks: plan.weeks, daysPerWeek: plan.days_per_week };
    // The days still to do, from where they really are in the plan.
    const ahead: WeekItem[] = [];
    let pos: { week: number; day: number } | null = { week: run.current_week as number, day: run.next_day as number };
    for (let i = 0; pos && i < 400; i++) {
      const item = planItem(planDays, plan.minutes, pos.week, pos.day);
      if (!item) break;
      ahead.push(item);
      const next = advancePlan(pos, shape);
      pos = next.completed ? null : { week: next.week, day: next.day };
    }
    const set = ((run.training_days as number[] | null) ?? []).filter((d) => d >= 0 && d <= 6);
    source = { today, startsOn: planStart ?? today, trainingDays: set.length ? set : DEFAULT_DAYS[Math.max(1, Math.min(7, plan.days_per_week))] ?? [0, 2, 4], done, active, upcoming: (i) => ahead[i] ?? null };
    kind = "plan";
    const landing = [...landingDates(source, horizon).keys()];
    planEnd = landing.length >= ahead.length ? landing.at(-1) ?? today : null;
  } else if (split) {
    const logsRes = await db.from("split_workout_logs").select("local_date, part, minutes").eq("user_id", ctx.userId).gte("local_date", from).order("local_date").limit(1000);
    if (logsRes.error) throw new Error("Could not load your week");
    source = splitSource(split, today, (logsRes.data ?? []) as { local_date: string; part: string; minutes: number | null }[], active);
    if (source) kind = "split";
  }

  const limits = limitsFor([...(kind === "plan" ? [planEnd] : kind === "split" ? [null] : []), ...(mealStart ? [null] : [])]);
  const weekStart = clampWeek(week ?? today, limits);
  const dates = weekDates(weekStart);
  const slots = source ? weekDays(source, weekStart) : null;
  const landing = source ? [...landingDates(source, addDays(dates[6]!, 8)).entries()] : [];
  const next: WeekNext | null = source ? nextWorkout(source) : null;

  const eaten = new Set<string>();
  if (mealRes.data && content && mealStart) for (const e of await loadEaten(ctx, content.slug, dates[0]!, dates[6]!)) eaten.add(`${e.eaten_on}|${e.slot}`);
  const recipes = new Map((content?.recipes ?? []).map((r) => [r.slug, r]));
  const mealsOn = (date: string): { meals: WeekMeal[]; ref: { week: number; day: number } | null } => {
    if (!content || !mealStart || date < mealStart) return { meals: [], ref: null };
    const ref = planToday(mealStart, date, content.weeks);
    const meals = dayEntries(content, ref.week, ref.day).map((e): WeekMeal => {
      const slot = e.slot as MealSlot;
      const slug = e.recipe_slug && recipes.has(e.recipe_slug) ? e.recipe_slug : null;
      return { key: `${date}-${slot}`, slot, label: SLOT_LABEL[e.sitting ?? slot], name: e.label, photo: recipePhotoUrl(slug), recipeSlug: slug, eaten: eaten.has(`${date}|${slot}`), snack: !e.sitting && slot.startsWith("snack"), ...(e.sitting ? { grouped: true } : {}) };
    });
    return { meals, ref };
  };

  const firstDay = await firstDayOf(ctx, weekStart, timezone, {
    split: splitRow.data ? (splitRow.data as { created_at?: string | null; starts_on: string }) : null,
    meal: mealRes.data && content ? (mealRes.data as { started_on: string; updated_at?: string | null }) : null,
  });
  const days = dates.map((date, i) => {
    const slot = slots?.[i]?.slot ?? { kind: "rest" as const };
    const m = mealsOn(date);
    const after = slot.kind === "rest" && date >= today ? landing.find(([d]) => d > date) : undefined;
    return { date, weekday: i, slot, meals: m.meals, mealRef: m.ref, nextAfter: after ? { date: after[0], item: after[1] } : null };
  }).filter((d) => d.date >= firstDay);

  const savedGoal = (saved.workout_goal as PlanGoal | null) ?? null;
  const goal: PlanGoal | null = kind === "plan" ? plan?.goal ?? savedGoal : kind === "split" ? (savedGoal && isSplitGoal(savedGoal) ? savedGoal : "muscle") : savedGoal ?? (saved.meal_goal ? GOAL_FROM_MEAL[saved.meal_goal] ?? null : null);
  const hasMeals = !!(content && mealStart);
  const want: SetupWant | null = kind && hasMeals ? "both" : kind ? "work" : hasMeals ? "meals" : null;
  const answers: SetupAnswers = {
    want, goal,
    experience: (saved.experience as Experience | null) ?? null,
    equipment: ((saved.equipment ?? []) as EquipmentKey[]),
    days: kind ? [...(source?.trainingDays ?? [])].sort((a, b) => a - b) : [],
    split: kind === "split" && split ? split.split : null,
    diet: saved.diet ?? null,
    avoid: [...(saved.allergies ?? []), ...(saved.restrictions ?? [])],
    dislikes: saved.dislikes ?? [],
    rhythm: saved.meal_rhythm ?? null,
  };
  return {
    today, weekStart, limits, workouts: kind, hasMeals, days, next,
    minutes: kind === "split" ? ((setupRes.data?.minutes as number | null | undefined) ?? 60) : null,
    planGoal: kind === "plan" ? plan?.goal ?? null : null,
    trainedToday: !!source?.done.has(today),
    firstName: ((profile.data?.name as string | null | undefined) ?? "").trim().split(/\s+/)[0] ?? "",
    teen, answers,
    plan: kind === "plan" && run && plan ? { slug: plan.slug, name: plan.name, userPlanId: run.id as string } : null,
    mealPlan: content && mealStart ? { slug: content.slug, name: content.name } : null,
  };
}

/**
 * "Training days" on a ready-made plan: only the weekdays move. The plan, its
 * week and the next day stay as they are; with fewer days than the plan has a
 * week it simply takes longer, in the same order.
 */
export async function reschedulePlanFor(ctx: Ctx, days: number[]): Promise<{ ok: true }> {
  const trainingDays = [...new Set(days)].sort((a, b) => a - b);
  const run = await ctx.supabase.from("user_plans").select("id").eq("user_id", ctx.userId).eq("status", "active").order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (run.error || !run.data) throw new Error("Could not change your training days");
  const { error } = await ctx.supabase.from("user_plans").update({ training_days: trainingDays, updated_at: new Date().toISOString() }).eq("id", run.data.id as string).eq("user_id", ctx.userId);
  if (error) throw new Error("Could not change your training days");
  return { ok: true };
}

/**
 * Stop workouts: the member's own split row goes, and an active ready-made
 * plan ends the way "End plan" does. Finished workouts, plan progress and the
 * split history stay. A workout running in the logger is not touched.
 */
export async function stopWorkoutsFor(ctx: Ctx): Promise<{ ok: true }> {
  const ended = await ctx.supabase.from("user_plans").update({ status: "stopped", updated_at: new Date().toISOString() }).eq("user_id", ctx.userId).eq("status", "active");
  if (ended.error) throw new Error("Could not stop your workouts");
  const { error } = await ctx.supabase.from("training_splits").delete().eq("user_id", ctx.userId);
  if (error) throw new Error("Could not stop your workouts");
  return { ok: true };
}
