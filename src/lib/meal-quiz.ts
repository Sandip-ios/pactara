/**
 * Meal plan quiz (new version, behind meal_plans_enabled): answer options,
 * under-18 limits, dislike conflict hiding, shared-goal carry rules and
 * deterministic meal plan matching. Pure.
 */
import type { PlanGoal } from "@/lib/workout-plans";

export type MealGoal = "lose-fat" | "build-muscle" | "eat-healthier" | "fuel-training";
export type MealOption = { value: string; label: string; hint: string; emoji: string };

export const MEAL_GOALS: (MealOption & { value: MealGoal })[] = [
  { value: "lose-fat", label: "Lose fat", hint: "Feel lighter", emoji: "🔥" },
  { value: "build-muscle", label: "Build muscle", hint: "Fuel strength", emoji: "💪" },
  { value: "eat-healthier", label: "Eat healthier", hint: "Everyday balance", emoji: "🥗" },
  { value: "fuel-training", label: "Fuel my training", hint: "Energy to perform", emoji: "⚡" },
];

export const MEAL_DIETS: MealOption[] = [
  { value: "classic", label: "Classic", hint: "All food groups, no restrictions", emoji: "🍽️" },
  { value: "flexitarian", label: "Flexitarian", hint: "Mostly plants, meat 1–3 times a week", emoji: "🥗" },
  { value: "low-carb", label: "Low carb", hint: "Cuts sugar, grains and pasta", emoji: "🥑" },
  { value: "keto", label: "Keto", hint: "Very low carb, meat and non-starchy veg", emoji: "🥩" },
  { value: "paleo", label: "Paleo", hint: "Meat and veg, no refined foods", emoji: "🥥" },
  { value: "pescatarian", label: "Pescatarian", hint: "Fish and seafood, no other meat", emoji: "🐟" },
  { value: "vegetarian", label: "Vegetarian", hint: "No meat or fish", emoji: "🥕" },
  { value: "vegan", label: "Vegan", hint: "Plants only", emoji: "🌱" },
];

export const ALLERGIES = ["Shellfish", "Fish", "Gluten", "Dairy", "Tree nuts", "Peanuts", "Soy", "Eggs", "Sesame", "Mustard"];
export const RESTRICTIONS = ["Halal", "Kosher", "No pork", "No alcohol"];
export const NONE = "None";

export const FOODS = [
  "Mushrooms", "Cilantro", "Onions", "Olives", "Tomatoes", "Peppers", "Eggplant", "Beets", "Avocado", "Broccoli",
  "Cauliflower", "Spinach", "Kale", "Beans", "Lentils", "Tofu", "Salmon", "Tuna", "Shrimp", "Beef", "Pork", "Lamb",
  "Turkey", "Cottage cheese", "Greek yogurt", "Oats", "Quinoa", "Sweet potato", "Coconut", "Peanut butter",
];

export const MEAL_RHYTHMS: MealOption[] = [
  { value: "3-meals", label: "3 meals", hint: "Breakfast, lunch and dinner", emoji: "🍽️" },
  { value: "3-meals-snacks", label: "3 meals + snacks", hint: "Three meals, with snacks between", emoji: "🍎" },
  { value: "2-meals", label: "2 meals", hint: "Two satisfying meals across the day", emoji: "🥪" },
  { value: "16-8", label: "Eating window (16:8)", hint: "All your meals within 8 hours", emoji: "⏰" },
];

/** Under 18: goal only Eat healthier / Fuel my training, no Keto, no 16:8. Same rule as the database guard. */
export const TEEN_MEAL_GOALS: MealGoal[] = ["eat-healthier", "fuel-training"];
export const mealGoalOptions = (teen: boolean) => (teen ? MEAL_GOALS.filter((o) => TEEN_MEAL_GOALS.includes(o.value)) : MEAL_GOALS);
export const mealDietOptions = (teen: boolean) => (teen ? MEAL_DIETS.filter((o) => o.value !== "keto") : MEAL_DIETS);
export const mealRhythmOptions = (teen: boolean) => (teen ? MEAL_RHYTHMS.filter((o) => o.value !== "16-8") : MEAL_RHYTHMS);

export const parseMealGoal = (v: unknown, teen = false): MealGoal | undefined =>
  mealGoalOptions(teen).some((o) => o.value === v) ? (v as MealGoal) : undefined;
export const parseDiet = (v: unknown, teen = false): string | undefined => (mealDietOptions(teen).some((o) => o.value === v) ? (v as string) : undefined);
export const parseRhythm = (v: unknown, teen = false): string | undefined => (mealRhythmOptions(teen).some((o) => o.value === v) ? (v as string) : undefined);

/** "None" is exclusive; any real allergy or restriction clears it. */
export function toggleMealRestriction(selected: string[], option: string) {
  if (option === NONE) return selected.includes(NONE) ? [] : [NONE];
  const rest = selected.filter((i) => i !== NONE);
  return rest.includes(option) ? rest.filter((i) => i !== option) : [...rest, option];
}

/** Foods hidden from the dislikes list because an allergy or restriction already rules them out. */
export const FOOD_CONFLICTS: Record<string, string[]> = {
  Peanuts: ["Peanut butter"],
  Fish: ["Salmon", "Tuna"],
  Shellfish: ["Shrimp"],
  Dairy: ["Cottage cheese", "Greek yogurt"],
  Soy: ["Tofu"],
  Halal: ["Pork"],
  "No pork": ["Pork"],
  Kosher: ["Pork", "Shrimp"],
};

export function hiddenFoods(avoid: string[]): Set<string> {
  return new Set(avoid.flatMap((a) => FOOD_CONFLICTS[a] ?? []));
}

export function visibleFoods(query: string, avoid: string[]): string[] {
  const hidden = hiddenFoods(avoid);
  const needle = query.trim().toLocaleLowerCase();
  return FOODS.filter((f) => !hidden.has(f) && (!needle || f.toLocaleLowerCase().includes(needle)));
}

/** Drop dislikes the allergies/restrictions now hide (they are covered anyway). */
export const cleanDislikes = (dislikes: string[], avoid: string[]) => {
  const hidden = hiddenFoods(avoid);
  return dislikes.filter((d) => FOODS.includes(d) && !hidden.has(d));
};

// ---- Shared goal: exact matches only ----
export const WORKOUT_TO_MEAL: Partial<Record<PlanGoal, MealGoal>> = { muscle: "build-muscle", fat_loss: "lose-fat" };
export const MEAL_TO_WORKOUT: Partial<Record<MealGoal, PlanGoal>> = { "build-muscle": "muscle", "lose-fat": "fat_loss" };
/** A teen never carries a goal they can't pick. */
export const carriedMealGoal = (workout: PlanGoal | null | undefined, teen = false): MealGoal | undefined => {
  const g = workout ? WORKOUT_TO_MEAL[workout] : undefined;
  return g && (!teen || TEEN_MEAL_GOALS.includes(g)) ? g : undefined;
};
export const carriedWorkoutGoal = (meal: string | null | undefined): PlanGoal | undefined =>
  meal ? MEAL_TO_WORKOUT[meal as MealGoal] : undefined;
export const mealQuestionCount = (workout: PlanGoal | null | undefined, teen = false) => (carriedMealGoal(workout, teen) ? 4 : 5);

/** Progress segments: with a carried goal the goal step is skipped, so 4 segments and step 2 shows as 1. */
export function mealProgress(step: number, carried: boolean) {
  return carried ? { question: Math.max(1, step - 1), total: 4 } : { question: step, total: 5 };
}

/** The workout goal step preselects the meal goal only when the meal quiz came first and the goal is an exact match. */
export function workoutGoalPreselect(saved: { workout_goal?: string | null; meal_goal?: string | null } | null | undefined): PlanGoal | undefined {
  if (!saved || saved.workout_goal) return undefined;
  return carriedWorkoutGoal(saved.meal_goal);
}

// ---- Matching ----
export type MealAnswers = {
  goal?: MealGoal;
  diet: string;
  allergies: string[];
  restrictions: string[];
  dislikes: string[];
  rhythm?: string;
};

export type MealPlan = {
  slug: string;
  name: string;
  coverUrl: string | null;
  weeks: number;
  daysPerWeek: number;
  goals: string[];
  diets: string[];
  primaryDiet: string | null;
  freeFrom: string[];
  freeFromWithSwaps: string[];
  ingredients: string[];
  rhythms: string[];
  tags: string[];
  sortOrder: number;
};

export type MealDroppable = "rhythm" | "goal";
export type MealRanked = { plan: MealPlan; why: string[]; dislikeHits: number };
export type MealMatch = { best: MealRanked; also: MealRanked[]; dropped: MealDroppable[] };

const lower = (s: string) => s.toLocaleLowerCase();

/** Diet, allergies and restrictions are hard filters and never dropped. */
export function passesHard(p: MealPlan, a: MealAnswers): boolean {
  return p.diets.includes(a.diet) && [...a.allergies, ...a.restrictions].every((x) => p.freeFromWithSwaps.includes(x));
}

export function dislikeHits(p: MealPlan, dislikes: string[]): number {
  const ing = new Set(p.ingredients.map(lower));
  return dislikes.filter((d) => ing.has(lower(d))).length;
}

function whyFor(p: MealPlan, a: MealAnswers, dropped: MealDroppable[]): string[] {
  const out: string[] = [];
  const goal = MEAL_GOALS.find((g) => g.value === a.goal);
  if (goal && !dropped.includes("goal") && p.goals.includes(goal.value)) out.push(goal.label);
  const diet = MEAL_DIETS.find((d) => d.value === a.diet)?.label;
  if (diet) out.push(diet);
  const rhythm = MEAL_RHYTHMS.find((r) => r.value === a.rhythm);
  if (rhythm && !dropped.includes("rhythm") && p.rhythms.includes(rhythm.value)) out.push(rhythm.label);
  return out.slice(0, 3);
}

/**
 * Try every stage for the member's own diet before compatible other diets.
 * Within a stage: fewer required swaps, dislikes, sort order, then slug.
 */
export function matchMealPlans(plans: MealPlan[], a: MealAnswers): MealMatch | null {
  const hard = plans.filter((p) => passesHard(p, a));
  const stages: MealDroppable[][] = [[], ["rhythm"], ["rhythm", "goal"]];
  const pools = [hard.filter((p) => p.primaryDiet === a.diet), hard.filter((p) => p.primaryDiet !== a.diet)];
  const swapCount = (p: MealPlan) => new Set([...a.allergies, ...a.restrictions].filter((x) => !p.freeFrom.includes(x))).size;
  for (const pool of pools) {
    for (const dropped of stages) {
      const fit = pool.filter(
        (p) => (dropped.includes("goal") || !a.goal || p.goals.includes(a.goal)) && (dropped.includes("rhythm") || !a.rhythm || p.rhythms.includes(a.rhythm)),
      );
      if (fit.length === 0) continue;
      const ranked = fit
        .map((plan) => ({ plan, why: whyFor(plan, a, dropped), dislikeHits: dislikeHits(plan, a.dislikes) }))
        .sort((x, y) => swapCount(x.plan) - swapCount(y.plan) || x.dislikeHits - y.dislikeHits || x.plan.sortOrder - y.plan.sortOrder || x.plan.slug.localeCompare(y.plan.slug));
      const best = ranked[0];
      if (best) return { best, also: ranked.slice(1, 3), dropped };
    }
  }
  return null;
}

/** Same pattern as the workout quiz: "No plan matched 3 meals too, so we left that filter off." */
export function mealDroppedNote(dropped: MealDroppable[], a: MealAnswers): string | null {
  const labels = dropped
    .map((k) => (k === "rhythm" ? MEAL_RHYTHMS.find((r) => r.value === a.rhythm)?.label : MEAL_GOALS.find((g) => g.value === a.goal)?.label))
    .filter((l): l is string => Boolean(l));
  if (labels.length === 0) return null;
  const what = labels.length === 1 ? labels[0] : `${labels[0]} or ${labels[1]}`;
  return `No plan matched ${what} too, so we left ${labels.length === 1 ? "that filter" : "those filters"} off.`;
}

export const mealMetaLine = (p: Pick<MealPlan, "weeks" | "daysPerWeek">) => `${p.weeks} weeks · ${p.daysPerWeek} days a week`;

// ---- Saved record ----
export type PlanAnswersRow = {
  workout_goal: string | null;
  experience: string | null;
  equipment: string[] | null;
  days: number | null;
  meal_goal: string | null;
  diet: string | null;
  allergies: string[] | null;
  restrictions: string[] | null;
  dislikes: string[] | null;
  meal_rhythm: string | null;
};

export const EMPTY_PLAN_ANSWERS: PlanAnswersRow = {
  workout_goal: null, experience: null, equipment: null, days: null, meal_goal: null, diet: null,
  allergies: null, restrictions: null, dislikes: null, meal_rhythm: null,
};

/** Split the step's combined pick into the stored allergy and restriction lists ("None" = both empty). */
export function splitAvoid(picked: string[]): { allergies: string[]; restrictions: string[] } {
  return { allergies: ALLERGIES.filter((x) => picked.includes(x)), restrictions: RESTRICTIONS.filter((x) => picked.includes(x)) };
}
export function joinAvoid(row: Pick<PlanAnswersRow, "allergies" | "restrictions">): string[] | null {
  if (row.allergies == null && row.restrictions == null) return null;
  const all = [...(row.allergies ?? []), ...(row.restrictions ?? [])];
  return all.length ? all : [NONE];
}

/** Under-18 cleanup: answers a teen can't have are treated as not set. */
export function teenSafe(row: PlanAnswersRow, teen: boolean): PlanAnswersRow {
  if (!teen) return row;
  return {
    ...row,
    meal_goal: parseMealGoal(row.meal_goal, true) ?? null,
    diet: parseDiet(row.diet, true) ?? null,
    meal_rhythm: parseRhythm(row.meal_rhythm, true) ?? null,
  };
}

/** Server-side check before a write (the database trigger enforces the same rule). */
export function teenViolation(patch: Partial<PlanAnswersRow>, teen: boolean): string | null {
  if (!teen) return null;
  if (patch.meal_goal && !TEEN_MEAL_GOALS.includes(patch.meal_goal as MealGoal)) return "goal";
  if (patch.diet === "keto") return "diet";
  if (patch.meal_rhythm === "16-8") return "rhythm";
  return null;
}

export function mealAnswersFrom(row: PlanAnswersRow): MealAnswers | null {
  if (!row.diet || row.allergies == null || row.restrictions == null) return null;
  return {
    goal: parseMealGoal(row.meal_goal),
    diet: row.diet,
    allergies: row.allergies,
    restrictions: row.restrictions,
    dislikes: row.dislikes ?? [],
    rhythm: row.meal_rhythm ?? undefined,
  };
}
