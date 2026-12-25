import type { SupabaseClient } from "@supabase/supabase-js";
import { savedSplitFrom } from "./daily-workout.server";
import { getMealPlanContent } from "./meal-plans/content.server";
import { dayEntries, planToday } from "./meal-plans/plan-view";
import { loadPlanAnswers } from "./plan-answers.server";
import type { Experience } from "./plan-quiz";
import { isSplitGoal, setupEquipmentText, type SetupWant } from "./plan-setup";
import type { SetupAnswers } from "./plan-setup-flow";
import { loadTrainingSplit, type PlanSetupResult, type SetupMealPlan, type SetupWorkout } from "./plan-setup.server";
import { partForDate, splitWeekday } from "./training-split";
import type { MatchEquipment } from "./workout-match";
import type { EquipmentKey, PlanGoal } from "./workout-plans";

type Ctx = { supabase: SupabaseClient; userId: string };
export type MyWeek = {
  firstName: string;
  teen: boolean;
  /** Their saved answers, in the shape the setup screens read (for the page and for "Change my plan"). */
  answers: SetupAnswers;
  result: Extract<PlanSetupResult, { conflict: null }>;
  /** Today is a training day whose workout isn't done yet. */
  canStart: boolean;
};

/** The My week page: the member's workout source (an active plan wins over a split), today's meals and their answers. */
export async function loadMyWeek(ctx: Ctx, today: string): Promise<MyWeek> {
  const [{ answers: saved, teen }, profile, planRes, splitRow, setupRes, mealRes] = await Promise.all([
    loadPlanAnswers(ctx),
    ctx.supabase.from("profiles").select("name").eq("id", ctx.userId).maybeSingle(),
    ctx.supabase.from("user_plans").select("id, plan_id, training_days, starts_on, plans(slug, name, goal)").eq("user_id", ctx.userId).eq("status", "active").order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    ctx.supabase.from("training_splits").select("split, days, starts_on, position, last_done_on").eq("user_id", ctx.userId).maybeSingle(),
    ctx.supabase.from("match_setups").select("equipment, minutes").eq("user_id", ctx.userId).maybeSingle(),
    ctx.supabase.from("member_meal_plans").select("plan_slug, started_on").eq("user_id", ctx.userId).maybeSingle(),
  ]);
  if (planRes.error || splitRow.error || mealRes.error) throw new Error("Could not load your week");

  let workout: SetupWorkout | null = null;
  let canStart = false;
  let days: number[] = [];
  let planGoal: PlanGoal | null = null;
  const run = planRes.data;
  const split = savedSplitFrom(splitRow.data);
  if (run) {
    const plan = run.plans as unknown as { slug: string; name: string; goal: PlanGoal } | null;
    const daysRes = await ctx.supabase.from("plan_days").select("day_number, week_number, title, minutes").eq("plan_id", run.plan_id as string).order("day_number");
    if (daysRes.error) throw new Error("Could not load your week");
    const all = daysRes.data ?? [];
    const firstWeek = all.some((d) => d.week_number === 1) ? all.filter((d) => d.week_number === 1) : all.filter((d) => d.week_number === null);
    days = ((run.training_days as number[] | null) ?? []).slice().sort();
    planGoal = plan?.goal ?? null;
    if (plan && days.length) {
      workout = { kind: "plan", slug: plan.slug, name: plan.name, trainingDays: days, startsOn: (run.starts_on as string | null) ?? null, days: firstWeek.map((d) => ({ dayNumber: d.day_number as number, title: d.title as string, minutes: (d.minutes as string | null) ?? null })) };
      canStart = days.includes(splitWeekday(today));
    }
  } else if (split) {
    const view = await loadTrainingSplit(ctx, today);
    if (view) {
      workout = { kind: "split", ...view, minutes: (setupRes.data?.minutes as number | null | undefined) ?? 60, equipment: setupEquipmentText(((setupRes.data?.equipment ?? []) as MatchEquipment[])) };
      days = [...split.days].sort();
      const day = partForDate(split, today);
      canStart = !!day && !day.rest && split.lastDoneOn !== today;
    }
  }

  let mealPlan: SetupMealPlan | null = null;
  const content = mealRes.data ? getMealPlanContent(mealRes.data.plan_slug as string) : null;
  if (mealRes.data && content) {
    const startedOn = mealRes.data.started_on as string;
    const { week, day } = planToday(startedOn, today, content.weeks);
    mealPlan = { slug: content.slug, name: content.name, startedOn, avoidsAll: true, today: dayEntries(content, week, day).map((e) => ({ slot: e.slot, name: e.label })) };
  }

  const savedGoal = (saved.workout_goal as PlanGoal | null) ?? null;
  // A split only goes with a split goal; a plan shows its own goal's photo.
  const goal: PlanGoal | null = workout?.kind === "plan" ? planGoal ?? savedGoal : workout?.kind === "split" ? (savedGoal && isSplitGoal(savedGoal) ? savedGoal : "muscle") : savedGoal;
  const want: SetupWant | null = workout && mealPlan ? "both" : workout ? "work" : mealPlan ? "meals" : null;
  const answers: SetupAnswers = {
    want, goal,
    experience: (saved.experience as Experience | null) ?? null,
    equipment: ((saved.equipment ?? []) as EquipmentKey[]),
    days,
    split: workout?.kind === "split" ? workout.split : null,
    diet: saved.diet ?? null,
    avoid: [...(saved.allergies ?? []), ...(saved.restrictions ?? [])],
    dislikes: saved.dislikes ?? [],
    rhythm: saved.meal_rhythm ?? null,
  };
  return {
    firstName: ((profile.data?.name as string | null | undefined) ?? "").trim().split(/\s+/)[0] ?? "",
    teen, answers, result: { conflict: null, workout, mealPlan }, canStart,
  };
}
