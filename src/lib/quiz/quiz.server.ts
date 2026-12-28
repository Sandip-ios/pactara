// Server-only: the public quiz reads the plan catalog, the exercise library and the recipes for people without an account.
import { loadMatchLibrary } from "@/lib/daily-workout.server";
import { getMealPlanContent } from "@/lib/meal-plans/content.server";
import { dailyWorkoutSeed } from "@/lib/daily-workout";
import { buildSplitWorkout } from "@/lib/workout-match";
import { SETUP_DEFAULT_MINUTES, wantsMeals, wantsWorkouts } from "@/lib/plan-setup";
import { loadMealPlans } from "@/lib/plan-answers.server";
import { getDishKinds } from "./dish-kinds.server";
import { getMealPairings } from "./meal-pairings.server";
import { canShow, pickQuizMeals, pickQuizWorkouts, quizMealEntries, type QuizLibraryExercise, type QuizMove, type QuizPlanRow } from "./quiz-week";
import type { StoredMeals, StoredWorkouts } from "./saved-plan";
import { QUIZ_WEEK_VERSION, type QuizInput, type QuizWeek, type QuizMeals, type QuizWorkouts } from "./quiz-types";

/** Plans, days and exercises can only be read signed in, so this uses the service client and returns one week of public content. */
async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

async function loadPlans(goal: string): Promise<QuizPlanRow[]> {
  const db = await admin();
  const { data, error } = await db.from("plans")
    .select("slug, name, goal, level, weeks, days_per_week, minutes, equipment_key, gear_short, plan_days(day_number, week_number, title, note, moves)")
    .eq("is_published", true).eq("goal", goal).order("sort_order");
  if (error) throw new Error("Could not load the plans");
  return (data ?? []).map((p) => ({
    slug: p.slug, name: p.name, goal: p.goal as QuizPlanRow["goal"], level: p.level, weeks: p.weeks, daysPerWeek: p.days_per_week, minutes: p.minutes,
    equipmentKey: p.equipment_key as QuizPlanRow["equipmentKey"], gearShort: p.gear_short,
    days: p.plan_days.map((d) => ({ dayNumber: d.day_number, weekNumber: d.week_number, title: d.title, note: d.note, moves: (Array.isArray(d.moves) ? d.moves : []) as unknown as QuizMove[] })),
  }));
}

async function loadLibrary(): Promise<QuizLibraryExercise[]> {
  const db = await admin();
  const [library, bare] = await Promise.all([loadMatchLibrary(db), db.from("exercises").select("id").is("owner_id", null).filter("instructions", "eq", "{}")]);
  if (bare.error) throw new Error("Could not load the exercises");
  const without = new Set((bare.data ?? []).map((e) => e.id));
  return library.map((e) => ({ ...e, hasSteps: !without.has(e.id) }));
}

async function loadSteps(ids: string[]): Promise<Map<string, string[]>> {
  if (!ids.length) return new Map();
  const { data, error } = await (await admin()).from("exercises").select("id, instructions").in("id", ids);
  if (error) throw new Error("Could not load the exercises");
  return new Map((data ?? []).map((e) => [e.id, e.instructions ?? []]));
}

async function workouts(input: QuizInput): Promise<QuizWorkouts | null> {
  if (!wantsWorkouts(input.want)) return null;
  const [plans, library] = await Promise.all([loadPlans(input.goal), loadLibrary()]);
  const week = await pickQuizWorkouts(input, plans, library, loadSteps);
  // There is a week for every set of answers; without one something failed to load, so the page offers another try.
  if (!week) throw new Error("No workouts for these answers");
  return week;
}

/** The visitor's first week. Nothing about them is stored. */
export async function buildQuizWeek(input: QuizInput, teen = false): Promise<QuizWeek> {
  const [w, m] = await Promise.all([
    workouts(input),
    wantsMeals(input.want) ? admin().then((db) => loadMealPlans({ supabase: db, userId: "" })).then((plans) => pickQuizMeals(input, plans, getMealPlanContent, getMealPairings, getDishKinds, teen)) : null,
  ]);
  return { v: QUIZ_WEEK_VERSION, workouts: w, meals: m };
}

/** The visitor's exact workouts in the form the app trains with: sets, reps and warm-ups included. */
export function storedWorkouts(w: QuizWorkouts, library: readonly QuizLibraryExercise[]): StoredWorkouts {
  const s = w.save;
  if (s.kind === "plan") {
    return { kind: "plan", planSlug: s.planSlug, title: w.title, trainingDays: s.trainingDays, days: w.days.map((d, i) => ({
      dayNumber: s.days[i]!.dayNumber, title: d.title, exercises: d.groups.flatMap((g) => g.items.map(({ id, name, dose }) => ({ id, name, dose }))) })) };
  }
  const shown = library.filter(canShow);
  const minutes = s.setup.minutes ?? SETUP_DEFAULT_MINUTES;
  return { kind: "split", title: w.title, split: s.split, trainingDays: s.trainingDays, setup: { ...s.setup, minutes }, days: s.days.map(({ date, part, abs, calves, calfSets }) => {
    const built = buildSplitWorkout({ part, abs, calves, calfSets, equipment: s.setup.equipment, level: s.setup.level, goal: s.setup.goal, minutes, library: shown, today: date, seed: dailyWorkoutSeed(s.seed, date) });
    if (!built) throw new Error("Could not build the workouts");
    return { part, abs, calves, calfSets, workout: built.workout };
  }) };
}

/** All weeks of the meal plan as the quiz served week 1. */
export function storedMeals(meals: QuizMeals, avoid: readonly string[]): StoredMeals {
  const { mealPlanSlug: slug, rhythm, dislikes } = meals.save;
  const content = getMealPlanContent(slug)!;
  const o = { rhythm, dislikes, pairings: getMealPairings(slug), kinds: getDishKinds(slug) };
  return {
    slug, name: content.name, rhythm, dislikes, avoid: avoid.filter((x) => x !== "None"),
    entries: Array.from({ length: content.weeks }, (_, i) => quizMealEntries(content, i + 1, o).map(({ role: _, ...e }) => e)).flat(),
  };
}

/**
 * The plan rebuilt from the answers, for keeping with an account. Under 18 the
 * app has no Lose fat: Get moving and Eat healthier take its place, and the
 * other meal goals follow the app's own under-18 rule.
 */
export async function buildSavedPlan(asked: QuizInput, teen: boolean): Promise<{ input: QuizInput; week: QuizWeek; workouts: StoredWorkouts | null; meals: StoredMeals | null; changedForAge: boolean }> {
  const input: QuizInput = teen && asked.goal === "fat_loss" ? { ...asked, goal: "beginner" } : asked;
  const week = await buildQuizWeek(input, teen);
  const before = teen && input === asked && week.meals ? (await buildQuizWeek({ ...asked, want: "meals" })).meals : null;
  return {
    input, week,
    workouts: week.workouts ? storedWorkouts(week.workouts, week.workouts.save.kind === "split" ? await loadLibrary() : []) : null,
    meals: week.meals ? storedMeals(week.meals, input.avoid ?? []) : null,
    changedForAge: input !== asked || (!!before && before.save.mealPlanSlug !== week.meals?.save.mealPlanSlug),
  };
}

/* ------------------------------ Android waitlist ----------------------------- */

/** More than this many new emails in ten minutes is a flood, not people. */
export const WAITLIST_BURST = 150;
const BURST_MS = 10 * 60_000;

/** Adds an email once; a repeat is a success. "busy" = too many at once, nothing was saved. */
export async function addToAndroidWaitlist(email: string, source: string | null): Promise<"saved" | "busy"> {
  const db = await admin();
  const recent = await db.from("android_waitlist").select("email", { count: "exact", head: true }).gte("created_at", new Date(Date.now() - BURST_MS).toISOString());
  if (recent.error) throw new Error("Could not save the email");
  if ((recent.count ?? 0) >= WAITLIST_BURST) return "busy";
  const { error } = await db.from("android_waitlist").upsert({ email, source }, { onConflict: "email", ignoreDuplicates: true });
  if (error) throw new Error("Could not save the email");
  return "saved";
}
