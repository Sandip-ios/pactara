/**
 * The plan a visitor saved from the public quiz, as it is stored (quiz_plans)
 * and as the app reads it back. Pure.
 */
import type { MealPlanContent, MealPlanEntry } from "@/lib/meal-plans/types";
import { weekdayOf } from "@/lib/meal-plans/plan-view";
import { planDayWords, withDayWords } from "@/lib/meal-plans/recipe-weekdays";
import type { SplitKey, StoredSplitDay } from "@/lib/training-split";
import type { MatchSetup } from "@/lib/workout-match";
import { quizLabelLines } from "./quiz-labels";

export type StoredWorkouts =
  | { kind: "plan"; planSlug: string; title: string; trainingDays: number[]; days: { dayNumber: number; title: string; exercises: { id: string; name: string; dose: string }[] }[] }
  | { kind: "split"; title: string; split: SplitKey; trainingDays: number[]; setup: MatchSetup; days: StoredSplitDay[] };
/** `entries` are all of the plan's weeks as served, day 1 = the first day (not Monday). */
export type StoredMeals = { slug: string; name: string; rhythm: string; avoid: string[]; dislikes: string[]; entries: MealPlanEntry[] };


const same = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((x) => b.includes(x));

/** The saved workouts apply only while the split, its days and the whole setup are still the ones they were made for. */
export function firstRoundApplies(
  w: StoredWorkouts, startedOn: string,
  split: { split: string; days: readonly number[]; startsOn: string }, setup: { equipment: readonly string[] | null; goal: string; level: string; minutes: number | null } | null,
): w is Extract<StoredWorkouts, { kind: "split" }> {
  return w.kind === "split" && w.split === split.split && split.startsOn === startedOn && same(w.trainingDays, split.days)
    && !!setup && same(w.setup.equipment, setup.equipment ?? []) && w.setup.goal === setup.goal && w.setup.level === setup.level && w.setup.minutes === setup.minutes;
}

/**
 * The meal plan with the saved dishes in it. The app looks days up by weekday
 * (1 = Monday), so the saved day 1 is put on the weekday the plan started.
 * Days named in recipes move along with it. Recipes also carry the quiz's
 * label checks for what they avoid.
 */
export function savedMealPlan(content: MealPlanContent, meals: StoredMeals, startedOn: string): MealPlanContent {
  const first = weekdayOf(startedOn) - 1;
  const entries = meals.entries.map((e) => ({ ...e, day: ((first + e.day - 1) % 7) + 1 }));
  const used = new Set(entries.map((e) => e.recipe_slug));
  const recipes = content.recipes.map((r0) => {
    const r = withDayWords(r0, (text) => planDayWords(text, first + 1));
    const lines = meals.avoid.length && used.has(r.slug) ? quizLabelLines(r, meals.avoid) : [];
    return lines.length ? { ...r, notes: [...r.notes, ...lines.map((text) => ({ label: "Label check", text }))] } : r;
  });
  return { ...content, entries, recipes };
}

/** False once they answered something else in the app: the plan then starts again as the app's own. */
export const mealAnswersMatch = (m: StoredMeals, a: { rhythm: string; allergies: readonly string[]; restrictions: readonly string[]; dislikes: readonly string[] }) =>
  m.rhythm === a.rhythm && same(m.avoid, [...a.allergies, ...a.restrictions]) && same(m.dislikes, a.dislikes);
