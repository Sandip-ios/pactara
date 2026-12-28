// Server-only: the public quiz reads the plan catalog, the exercise library and the recipes for people without an account.
import { loadMatchLibrary } from "@/lib/daily-workout.server";
import { getMealPlanContent } from "@/lib/meal-plans/content.server";
import { wantsMeals, wantsWorkouts } from "@/lib/plan-setup";
import { loadMealPlans } from "@/lib/plan-answers.server";
import { getDishKinds } from "./dish-kinds.server";
import { getMealPairings } from "./meal-pairings.server";
import { pickQuizMeals, pickQuizWorkouts, type QuizLibraryExercise, type QuizMove, type QuizPlanRow } from "./quiz-week";
import { QUIZ_WEEK_VERSION, type QuizInput, type QuizWeek, type QuizWorkouts } from "./quiz-types";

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
export async function buildQuizWeek(input: QuizInput): Promise<QuizWeek> {
  const [w, m] = await Promise.all([
    workouts(input),
    wantsMeals(input.want) ? admin().then((db) => loadMealPlans({ supabase: db, userId: "" })).then((plans) => pickQuizMeals(input, plans, getMealPlanContent, getMealPairings, getDishKinds)) : null,
  ]);
  return { v: QUIZ_WEEK_VERSION, workouts: w, meals: m };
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
