/**
 * Plan setup (new-version signup, after the profile photo): how the answers
 * turn into a Workout Match setup, a ready-made plan and a meal goal. Pure.
 */
import { visibleMealPlans } from "@/lib/meal-discover";
import { matchMealPlans, splitAvoid, cleanDislikes, type MealGoal, type MealMatch, type MealPlan } from "@/lib/meal-quiz";
import { matchPlans, type Experience, type QuizPlan } from "@/lib/plan-quiz";
import type { SplitGoal } from "@/lib/training-split";
import { equipmentLabel, type MatchEquipment, type MatchGoal, type MatchLevel, type MatchMinutes, type MatchSetup } from "@/lib/workout-match";
import type { EquipmentKey, PlanGoal } from "@/lib/workout-plans";

export type SetupWant = "work" | "meals" | "both";
export const wantsWorkouts = (want: SetupWant) => want !== "meals";
export const wantsMeals = (want: SetupWant) => want !== "work";

/** Goals that get a training split; the others start a ready-made plan. */
export const SPLIT_GOALS: SplitGoal[] = ["muscle", "fat_loss", "glutes", "strength"];
export const isSplitGoal = (goal: PlanGoal): goal is SplitGoal => (SPLIT_GOALS as PlanGoal[]).includes(goal);

const MATCH_GOAL: Record<SplitGoal, MatchGoal> = { muscle: "muscle", glutes: "muscle", strength: "strength", fat_loss: "fat" };
const MATCH_EQUIPMENT: Partial<Record<EquipmentKey, MatchEquipment>> = { none: "bodyweight", dumbbells: "dumbbells", band: "bands", kettlebell: "kettlebells", gym: "gym" };
/** Minutes a first setup gets; an existing setup keeps its own. */
export const SETUP_DEFAULT_MINUTES: MatchMinutes = 60;

/** The quiz's equipment as the builder's, in the builder's order; nothing usable means bodyweight. */
export function setupEquipment(equipment: readonly EquipmentKey[]): MatchEquipment[] {
  const picked = new Set(equipment.map((k) => MATCH_EQUIPMENT[k]).filter((k): k is MatchEquipment => !!k));
  const out = (["gym", "dumbbells", "kettlebells", "bands", "bodyweight"] as MatchEquipment[]).filter((k) => picked.has(k));
  return out.length ? out : ["bodyweight"];
}
/** "Full gym", "Dumbbells + Bands", or "No equipment" for bodyweight only. */
export function setupEquipmentText(equipment: readonly MatchEquipment[]): string {
  const own = equipment.filter((e) => e !== "bodyweight");
  return own.length ? equipmentLabel(own) : "No equipment";
}
export const setupLevel = (experience: Experience): MatchLevel => (experience === "new" ? "beginner" : "intermediate");

/** The Workout Match setup a split member trains with. */
export function setupMatchSetup(goal: SplitGoal, experience: Experience, equipment: readonly EquipmentKey[], existingMinutes: MatchMinutes | null | undefined): MatchSetup {
  return { equipment: setupEquipment(equipment), level: setupLevel(experience), goal: MATCH_GOAL[goal], minutes: existingMinutes ?? SETUP_DEFAULT_MINUTES };
}

const MEAL_GOAL: Record<PlanGoal, MealGoal> = {
  muscle: "build-muscle", glutes: "build-muscle", strength: "build-muscle", fat_loss: "lose-fat", beginner: "eat-healthier", mobility: "eat-healthier", run: "fuel-training",
};
const TEEN_MEAL_GOAL: Record<MealGoal, MealGoal> = { "build-muscle": "fuel-training", "lose-fat": "eat-healthier", "eat-healthier": "eat-healthier", "fuel-training": "fuel-training" };
/** The meal goal that goes with a workout goal; under 18 it is always Fuel my training or Eat healthier. */
export function setupMealGoal(goal: PlanGoal, teen: boolean): MealGoal {
  const g = MEAL_GOAL[goal];
  return teen ? TEEN_MEAL_GOAL[g] : g;
}

/** Under 18: keto and the 16:8 eating window are refused. */
export function setupTeenViolation(input: { diet?: string | null | undefined; rhythm?: string | null | undefined }, teen: boolean): "diet" | "rhythm" | null {
  if (!teen) return null;
  if (input.diet === "keto") return "diet";
  if (input.rhythm === "16-8") return "rhythm";
  return null;
}

/** The best ready-made plan of the same goal (a runner always counts as having shoes); null when none is published. */
export function setupReadyPlan<T extends QuizPlan>(plans: readonly T[], a: { goal: PlanGoal; experience: Experience; equipment: readonly EquipmentKey[]; days: number }): T | null {
  const equipment = a.goal === "run" && !a.equipment.includes("shoes") ? [...a.equipment, "shoes" as const] : [...a.equipment];
  return matchPlans(plans.filter((p) => p.goal === a.goal), { goal: a.goal, experience: a.experience, equipment, days: a.days }, null)?.best.plan ?? null;
}

export type SetupMealAnswers = { goal: MealGoal; diet: string; allergies: string[]; restrictions: string[]; dislikes: string[]; rhythm: string };
/** The stored meal answers from the setup's picks ("None" = no allergies or restrictions). */
export function setupMealAnswers(input: { goal: PlanGoal; diet: string; avoid: readonly string[]; dislikes: readonly string[]; rhythm: string }, teen: boolean): SetupMealAnswers {
  const { allergies, restrictions } = splitAvoid([...input.avoid]);
  return { goal: setupMealGoal(input.goal, teen), diet: input.diet, allergies, restrictions, dislikes: cleanDislikes([...input.dislikes], [...allergies, ...restrictions]), rhythm: input.rhythm };
}

/** Allergies and restrictions are never dropped: null means no plan is safe for them. */
export function setupMealMatch<T extends MealPlan>(plans: T[], answers: SetupMealAnswers, teen: boolean): MealMatch | null {
  return matchMealPlans(visibleMealPlans(plans, teen), answers);
}
