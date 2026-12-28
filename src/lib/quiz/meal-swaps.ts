/**
 * Takes dishes with a food the visitor doesn't like out of the quiz's week and
 * puts another dish of the same plan in their place. No randomness: the same
 * answers give the same week. Allergies are settled before this, by the plan's
 * free_from; every replacement comes from that same plan. Pure.
 */
import type { MealPlanContent, MealPlanEntry, MealRecipe } from "@/lib/meal-plans/types";
import { dislikedIn } from "./food-match";

export type DishGroup = "breakfast" | "main" | "snack";
/** The approved list (dish-kinds.json): the plan's recipes by group, each with its kind. */
export type DishKinds = Record<DishGroup, Record<string, string>>;

const GROUPS: DishGroup[] = ["breakfast", "main", "snack"];
/** Kinds that may also stand in for each other. */
const NEAR: Record<DishGroup, string[][]> = {
  breakfast: [["full", "light"]],
  main: [["lunch", "dinner"]],
  snack: [["sweet", "fruit"], ["dip", "crunch", "roll", "jerky", "eggs"]],
};
const SLOTS: MealPlanEntry["slot"][] = ["breakfast", "lunch", "dinner", "snack1", "snack2"];
const inOrder = (a: MealPlanEntry, b: MealPlanEntry) => a.day - b.day || SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot);

type Room = { share: number; kcal: number };
const CLOSE: Room = { share: 0.25, kcal: 80 };
const WIDER: Room = { share: 0.45, kcal: 150 };

/**
 * The week with every disliked dish swapped where one fits. A dish with no
 * replacement stays; the page tags it.
 */
export function swapDisliked(plan: Pick<MealPlanContent, "recipes">, entries: readonly MealPlanEntry[], dislikes: readonly string[], kinds: DishKinds | null, twoMeals: boolean): MealPlanEntry[] {
  const week = [...entries].sort(inOrder);
  if (!dislikes.length || !kinds) return week;
  const recipes = new Map(plan.recipes.map((r) => [r.slug, r]));
  const fine = new Set(plan.recipes.filter((r) => !dislikedIn(r, dislikes).length).map((r) => r.slug));
  const kcal = (r: MealRecipe) => r.kcal ?? 0;

  const standsIn = (group: DishGroup, a: string, b: string) =>
    a === b || (!(twoMeals && group === "breakfast") && NEAR[group].some((k) => k.includes(a) && k.includes(b)));

  /** The best dish for these places in the week; null when none fits. */
  const find = (old: MealRecipe, places: readonly number[], room: Room, keepsLeftovers: boolean): MealRecipe | null => {
    const group = GROUPS.find((g) => kinds[g][old.slug]);
    if (!group) return null;
    const list = kinds[group];
    const days = new Set(places.map((i) => week[i]!.day));
    const onThoseDays = new Set(week.filter((e) => days.has(e.day)).map((e) => e.recipe_slug));
    const inWeek = new Set(week.map((e) => e.recipe_slug));
    const off = (r: MealRecipe) => Math.abs(kcal(r) - kcal(old));
    const most = Math.max(kcal(old) * room.share, room.kcal);
    return plan.recipes
      .filter((r) => fine.has(r.slug) && !!list[r.slug] && standsIn(group, list[old.slug]!, list[r.slug]!)
        && !onThoseDays.has(r.slug) && (!keepsLeftovers || r.servings >= 2) && off(r) <= most)
      .sort((a, b) => Number(inWeek.has(a.slug)) - Number(inWeek.has(b.slug)) || off(a) - off(b) || (a.slug < b.slug ? -1 : 1))[0] ?? null;
  };
  const put = (i: number, r: MealRecipe, leftovers: boolean) => {
    week[i] = { ...week[i]!, recipe_slug: r.slug, label: leftovers ? `${r.name} (leftovers)` : r.name, leftovers };
  };

  const disliked = [...new Set(week.flatMap((e) => (e.recipe_slug && recipes.has(e.recipe_slug) && !fine.has(e.recipe_slug) ? [e.recipe_slug] : [])))];
  for (const slug of disliked) {
    const old = recipes.get(slug)!;
    const places = week.flatMap((e, i) => (e.recipe_slug === slug ? [i] : []));
    // One dish for all of them, so leftovers still match the meal they come from.
    const all = find(old, places, CLOSE, places.some((i) => week[i]!.leftovers));
    if (all) { for (const i of places) put(i, all, week[i]!.leftovers); continue; }
    // On its own, a leftovers day is a freshly cooked dish.
    for (const room of [CLOSE, WIDER]) for (const i of places) {
      const one = week[i]!.recipe_slug === slug ? find(old, [i], room, false) : null;
      if (one) put(i, one, false);
    }
    // When the day it was cooked was swapped but a later one stays, that one is cooked fresh.
    for (const i of places) {
      const e = week[i]!;
      if (e.recipe_slug === slug && e.leftovers && !week.some((x) => x.recipe_slug === slug && x.day < e.day)) put(i, old, false);
    }
  }
  return week;
}
