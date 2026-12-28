import type { SupabaseClient } from "@supabase/supabase-js";
import { loadSavedSplit } from "./daily-workout.server";
import { signAvatarThumbs } from "./media-urls";
import { getMealPlanContent } from "./meal-plans/content.server";
import { memberMealContent, sameMealAnswers } from "./quiz/member-meals.server";
import { startMealPlan } from "./meal-plans/meal-plan-page.server";
import { dayEntries, mondayOf, planToday } from "./meal-plans/plan-view";
import type { MealSlot } from "./meal-plans/types";
import type { PlanAnswersRow } from "./meal-quiz";
import { loadMealPlans, loadPlanAnswers, savePlanAnswers } from "./plan-answers.server";
import type { Experience, QuizPlan } from "./plan-quiz";
import { dislikeHits } from "./meal-quiz";
import { isSplitGoal, setupEquipmentText, setupMatchSetup, setupMealAnswers, setupMealMatch, setupReadyPlan, setupTeenViolation, wantsMeals, wantsWorkouts, type SetupWant } from "./plan-setup";
import { leavePlanFor, setPlanScheduleFor, startPlanFor } from "./plan-start.server";
import { isSplitOffered, keepSplitPlace, splitLabel, splitWeekFrom, splitWeekday, trainingOrder, type SavedSplit, type SplitKey, type SplitToday } from "./training-split";
import type { MatchMinutes } from "./workout-match";
import type { EquipmentKey, PlanGoal } from "./workout-plans";

type Ctx = { supabase: SupabaseClient; userId: string };

export type PlanSetupInput = {
  want: SetupWant;
  goal: PlanGoal;
  experience?: Experience | undefined;
  equipment?: EquipmentKey[] | undefined;
  /** Training weekdays, 0 = Monday … 6 = Sunday. */
  days?: number[] | undefined;
  split?: SplitKey | undefined;
  diet?: string | undefined;
  /** Allergies and restrictions together; "None" for neither. */
  avoid?: string[] | undefined;
  dislikes?: string[] | undefined;
  rhythm?: string | undefined;
  /** The member's local date. */
  today: string;
  /** End the active workout plan to train by the split instead. */
  replacePlan?: boolean | undefined;
};

export type TrainingSplitView = { split: SplitKey; label: string; startsOn: string; days: number[]; week: SplitToday[] };
export type SetupWorkout =
  | ({ kind: "split"; /** Workout length and equipment of their setup, as the plan screen shows them. */ minutes: number; equipment: string } & TrainingSplitView)
  | { kind: "plan"; slug: string; name: string; trainingDays: number[]; startsOn: string | null; days: { dayNumber: number; title: string; minutes: string | null }[] };
/** avoidsAll: none of the foods they would rather skip are in the plan (allergies and restrictions are always kept out). */
export type SetupMealPlan = { slug: string; name: string; startedOn: string; avoidsAll: boolean; today: { slot: MealSlot; name: string }[] };
export type PlanSetupResult =
  | { conflict: "active-plan"; planName: string }
  | { conflict: null; workout: SetupWorkout | null; mealPlan: SetupMealPlan | null };

const sameSet = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((d) => b.includes(d));

function splitView(saved: SavedSplit, today: string): TrainingSplitView | null {
  // Weekday labels follow where the member is in the pattern, as of their today.
  const week = splitWeekFrom(saved, today);
  return week ? { split: saved.split, label: splitLabel(saved.split), startsOn: saved.startsOn, days: saved.days, week } : null;
}

/** The caller's saved training split with its week, or null. */
export async function loadTrainingSplit(ctx: Ctx, today: string = new Date().toISOString().slice(0, 10)): Promise<TrainingSplitView | null> {
  const { saved, error } = await loadSavedSplit(ctx.supabase, ctx.userId);
  if (error) throw new Error("Could not load your training split");
  return saved ? splitView(saved, today) : null;
}

async function saveSplit(ctx: Ctx, input: PlanSetupInput & { experience: Experience; equipment: EquipmentKey[]; days: number[]; split: SplitKey }, activePlanId: string | null): Promise<SetupWorkout> {
  if (!isSplitGoal(input.goal)) throw new Error("That goal doesn't use a split");
  // The same end the plan page's "End plan" does: the run stops, its history stays.
  if (activePlanId) await leavePlanFor(ctx, activePlanId);

  const setupRes = await ctx.supabase.from("match_setups").select("minutes").eq("user_id", ctx.userId).maybeSingle();
  if (setupRes.error) throw new Error("Could not save your training setup");
  const setup = setupMatchSetup(input.goal, input.experience, input.equipment, (setupRes.data?.minutes ?? null) as MatchMinutes | null);
  const { error: setupErr } = await ctx.supabase.from("match_setups")
    .upsert({ user_id: ctx.userId, equipment: setup.equipment, level: setup.level, goal: setup.goal, minutes: setup.minutes, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (setupErr) throw new Error("Could not save your training setup");

  const existingRes = await loadSavedSplit(ctx.supabase, ctx.userId);
  if (existingRes.error) throw new Error("Could not save your training split");
  const existing = existingRes.saved;
  // A retry (or the same choice again) keeps the row as it is: same order, same start.
  let saved: SavedSplit;
  if (existing && existing.split === input.split && sameSet(existing.days, input.days)) saved = existing;
  else {
    // New days or a new split keep their place: the next workout stays the same part when the new week has it,
    // and a workout done today still counts for today. Finished workouts in the history are never touched.
    const days = trainingOrder(input.days, splitWeekday(input.today));
    saved = { split: input.split, days, startsOn: input.today, position: keepSplitPlace(existing, { split: input.split, days }), lastDoneOn: existing?.lastDoneOn ?? null, lastDonePart: existing?.lastDonePart ?? null };
    const { error } = await ctx.supabase.from("training_splits")
      .upsert({ user_id: ctx.userId, split: saved.split, days: saved.days, starts_on: saved.startsOn, position: saved.position ?? 0, last_done_on: saved.lastDoneOn ?? null, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    if (error) throw new Error("Could not save your training split");
  }
  const view = splitView(saved, input.today);
  if (!view) throw new Error("Could not save your training split");
  return { kind: "split", ...view, minutes: setup.minutes ?? 60, equipment: setupEquipmentText(setup.equipment) };
}

async function startReadyPlan(ctx: Ctx, input: PlanSetupInput & { experience: Experience; equipment: EquipmentKey[]; days: number[] }): Promise<SetupWorkout | null> {
  const { data: rows, error } = await ctx.supabase.from("plans").select("id, slug, name, goal, level, days_per_week, equipment_key, gear_short").eq("is_published", true).order("sort_order");
  if (error) throw new Error("Could not load the plans");
  const catalog = (rows ?? []).map((p) => ({ id: p.id as string, name: p.name as string, slug: p.slug, goal: p.goal, level: p.level, daysPerWeek: p.days_per_week, equipmentKey: p.equipment_key, gearShort: p.gear_short })) as unknown as (QuizPlan & { id: string; name: string })[];
  const plan = setupReadyPlan(catalog, { goal: input.goal, experience: input.experience, equipment: input.equipment, days: input.days.length });
  if (!plan) return null;

  const before = await ctx.supabase.from("user_plans").select("id, starts_on").eq("user_id", ctx.userId).eq("plan_id", plan.id).eq("status", "active").maybeSingle();
  if (before.error) throw new Error("Could not start your plan");
  const { userPlanId } = await startPlanFor(ctx, plan.id, false);
  // A run already under way keeps its start date; a new or resumed one starts today.
  const keepStart = before.data?.id === userPlanId && before.data.starts_on ? (before.data.starts_on as string) : null;
  const trainingDays = [...new Set(input.days)].sort();
  await setPlanScheduleFor(ctx, keepStart ? { userPlanId, trainingDays } : { userPlanId, trainingDays, startsOn: input.today });

  const daysRes = await ctx.supabase.from("plan_days").select("day_number, week_number, title, minutes").eq("plan_id", plan.id).order("day_number");
  if (daysRes.error) throw new Error("Could not load your plan");
  const all = daysRes.data ?? [];
  const firstWeek = all.some((d) => d.week_number === 1) ? all.filter((d) => d.week_number === 1) : all.filter((d) => d.week_number === null);
  return { kind: "plan", slug: plan.slug, name: plan.name, trainingDays, startsOn: keepStart ?? input.today, days: firstWeek.map((d) => ({ dayNumber: d.day_number as number, title: d.title as string, minutes: (d.minutes as string | null) ?? null })) };
}

async function startMeals(ctx: Ctx, input: PlanSetupInput & { diet: string; avoid: string[]; dislikes: string[]; rhythm: string }, teen: boolean): Promise<SetupMealPlan | null> {
  const answers = setupMealAnswers(input, teen);
  // Only plans whose content this build has can be started.
  const plans = (await loadMealPlans(ctx)).filter((p) => getMealPlanContent(p.slug));
  const match = setupMealMatch(plans, answers, teen);
  // Nothing safe for their allergies and restrictions: start nothing.
  if (!match) return null;
  const slug = match.best.plan.slug;
  const catalog = getMealPlanContent(slug);
  if (!catalog) return null;

  const mine = await ctx.supabase.from("member_meal_plans").select("plan_slug, started_on, updated_at").eq("user_id", ctx.userId).maybeSingle();
  if (mine.error) throw new Error("Could not start your meal plan");
  // Same start rule as the meal plan page: the Monday of this week. A retry keeps the plan already started.
  // One saved from the quiz stays only while its answers do.
  const kept = mine.data?.plan_slug === slug && (await sameMealAnswers(ctx.supabase, ctx.userId, mine.data, answers));
  const content = (kept ? await memberMealContent(ctx.supabase, ctx.userId, mine.data) : null) ?? catalog;
  const startedOn = kept && mine.data ? (mine.data.started_on as string) : (await startMealPlan(ctx, slug, mondayOf(input.today))).startedOn;
  const { week, day } = planToday(startedOn, input.today, content.weeks);
  return { slug, name: content.name, startedOn, avoidsAll: dislikeHits(match.best.plan, answers.dislikes) === 0, today: dayEntries(content, week, day).map((e) => ({ slot: e.slot, name: e.label })) };
}

/**
 * Saves the plan setup in one go. Every write is an upsert or a guarded
 * start, so calling it again after a lost reply changes nothing.
 */
export async function savePlanSetupFor(ctx: Ctx, input: PlanSetupInput): Promise<PlanSetupResult> {
  const work = wantsWorkouts(input.want);
  const meals = wantsMeals(input.want);
  const days = work ? [...new Set(input.days ?? [])].sort() : [];
  const split = work && isSplitGoal(input.goal);
  if (work && (!input.experience || !input.equipment?.length || !days.length)) throw new Error("Your training answers are missing");
  if (split && (!input.split || !isSplitOffered(input.split, days.length))) throw new Error("That split isn't available for those days");
  if (meals && (!input.diet || !input.avoid || !input.dislikes || !input.rhythm)) throw new Error("Your meal answers are missing");

  const { teen } = await loadPlanAnswers(ctx);
  if (meals && setupTeenViolation(input, teen)) throw new Error("That answer isn't available for your account");

  let activePlanId: string | null = null;
  if (split) {
    const active = await ctx.supabase.from("user_plans").select("id, plans(name)").eq("user_id", ctx.userId).eq("status", "active").order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (active.error) throw new Error("Could not check your plan");
    if (active.data) {
      // Nothing is saved until they choose to end the plan.
      if (!input.replacePlan) return { conflict: "active-plan", planName: (active.data.plans as unknown as { name: string } | null)?.name ?? "Your plan" };
      activePlanId = active.data.id as string;
    }
  }

  // Only the answers they were asked: anything else stays as it is.
  const patch: Partial<PlanAnswersRow> = {};
  if (work) Object.assign(patch, { workout_goal: input.goal, experience: input.experience, equipment: input.equipment, days: days.length });
  const mealInput = meals ? { ...input, diet: input.diet!, avoid: input.avoid!, dislikes: input.dislikes!, rhythm: input.rhythm! } : null;
  if (mealInput) {
    const a = setupMealAnswers(mealInput, teen);
    Object.assign(patch, { meal_goal: a.goal, diet: a.diet, allergies: a.allergies, restrictions: a.restrictions, dislikes: a.dislikes, meal_rhythm: a.rhythm });
  }
  await savePlanAnswers(ctx, patch);

  let workout: SetupWorkout | null = null;
  if (work) {
    const w = { ...input, experience: input.experience!, equipment: input.equipment!, days };
    workout = split ? await saveSplit(ctx, { ...w, split: input.split! }, activePlanId) : await startReadyPlan(ctx, w);
  }
  const mealPlan = mealInput ? await startMeals(ctx, mealInput, teen) : null;
  return { conflict: null, workout, mealPlan };
}

/** What the setup screens need before the first question: first name, profile photo and the under-18 limits. */
export async function loadPlanSetupStart(ctx: Ctx): Promise<{ firstName: string; avatarUrl: string | null; teen: boolean }> {
  const [{ teen }, profile] = await Promise.all([
    loadPlanAnswers(ctx),
    ctx.supabase.from("profiles").select("name, avatar_url").eq("id", ctx.userId).maybeSingle(),
  ]);
  const path = (profile.data?.avatar_url as string | null | undefined) ?? null;
  let avatarUrl: string | null = null;
  if (path) avatarUrl = path.startsWith("http") ? path : (await signAvatarThumbs(ctx.supabase, [path], 192)).get(path) ?? null;
  return { firstName: ((profile.data?.name as string | null | undefined) ?? "").trim().split(/\s+/)[0] ?? "", avatarUrl, teen };
}
