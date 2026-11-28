import { describe, expect, it } from "vitest";
import { getMealPlanContent } from "../meal-plans/content.server";
import {
  allergyBanner, buildGroceries, dailyAverages, dayTotals, dislikeBanner, mentions, mondayOf, parseIngredient, planDate, planToday, recipeSwaps, weekCooks,
} from "../meal-plans/plan-view";
import type { MealPlanContent, MealRecipe } from "../meal-plans/types";

const recipe = (over: Partial<MealRecipe>): MealRecipe => ({
  slug: "r", name: "R", sort_order: 0, meal: "dinner", servings: 1, servings_note: null, time: "10 min", kcal: 500, protein_g: 30, carbs_g: 40, fat_g: 20,
  net_carbs_g: null, per_serving: false, ingredients: [], steps: [], notes: [], ...over,
});
const plan = (over: Partial<MealPlanContent>): MealPlanContent => ({
  sort_order: 1, slug: "p", name: "P", summary: "", weeks: 1, days_per_week: 1, goals: [], primary_diet: "classic", diets: [], free_from: [], free_from_with_swaps: [],
  ingredients: [], rhythms: [], tags: [], details: { daily_shape: "", free_from: "", halal_kosher: "", prep: "", label_checks: "", swaps_intro: "" },
  swaps: [], recipes: [], entries: [], ...over,
});

describe("day totals and averages", () => {
  const p = plan({
    weeks: 1, days_per_week: 2,
    recipes: [recipe({ slug: "a", kcal: 500, protein_g: 30, carbs_g: 40, fat_g: 20 })],
    entries: [
      { week: 1, day: 1, slot: "dinner", label: "A", recipe_slug: "a", leftovers: false },
      { week: 1, day: 1, slot: "snack1", label: "Pear", recipe_slug: null, leftovers: false },
      { week: 1, day: 2, slot: "dinner", label: "A", recipe_slug: "a", leftovers: true },
    ],
  });
  it("counts a fruit slot as 80 cal, 1 g protein, 20 g carbs, 0 g fat", () => {
    expect(dayTotals(p, 1, 1)).toEqual({ kcal: 580, protein: 31, carbs: 60, fat: 20 });
  });
  it("averages every day of the plan", () => {
    expect(dailyAverages(p)).toEqual({ kcal: 540, protein: 31, carbs: 50, fat: 20 });
  });
  it("uses net carbs when the recipe has them", () => {
    const q = plan({ ...p, recipes: [recipe({ slug: "a", carbs_g: 40, net_carbs_g: 8 })] });
    expect(dayTotals(q, 1, 2).carbs).toBe(8);
  });
});

describe("week and day", () => {
  it("starts on the Monday of the current week", () => expect(mondayOf("2026-11-28")).toBe("2026-11-23"));
  it("cycles weeks 1 to 4 and uses today's weekday", () => {
    expect(planToday("2026-11-23", "2026-11-23")).toEqual({ week: 1, day: 1 });
    expect(planToday("2026-11-23", "2026-11-29")).toEqual({ week: 1, day: 7 });
    expect(planToday("2026-11-23", "2026-12-02")).toEqual({ week: 2, day: 3 });
    expect(planToday("2026-11-23", "2026-12-21")).toEqual({ week: 1, day: 1 });
  });
  it("maps a week/day to this cycle's date", () => {
    expect(planDate("2026-11-23", "2026-12-22", 2, 3)).toBe("2026-12-30");
  });
});

describe("groceries", () => {
  it("parses a leading metric amount", () => {
    expect(parseIngredient("150 g (5 oz) salmon fillet")).toMatchObject({ key: "salmon fillet", grams: 150 });
    expect(parseIngredient("1.2 litres water")).toMatchObject({ ml: 1200 });
    expect(parseIngredient("250 ml (1 cup) oat milk")).toMatchObject({ key: "oat milk", ml: 250 });
    expect(parseIngredient("2 bell peppers, sliced")).toMatchObject({ key: "bell pepper", grams: undefined });
  });
  const p = plan({
    recipes: [
      recipe({ slug: "batch", name: "Batch", meal: "lunch", servings: 3, ingredients: ["450 g lean ground turkey", "1 onion, diced"] }),
      recipe({ slug: "din", name: "Din", servings: 2, ingredients: ["100 g ground turkey", "2 onions"] }),
    ],
    entries: [
      ...[1, 2, 3, 4].map((d) => ({ week: 1, day: d, slot: "lunch" as const, label: "Batch", recipe_slug: "batch", leftovers: false })),
      { week: 1, day: 1, slot: "dinner", label: "Din", recipe_slug: "din", leftovers: false },
      { week: 1, day: 2, slot: "dinner", label: "Din", recipe_slug: "din", leftovers: true },
      { week: 1, day: 1, slot: "snack1", label: "Apple", recipe_slug: null, leftovers: false },
      { week: 1, day: 2, slot: "snack1", label: "Apple", recipe_slug: null, leftovers: false },
    ],
  });
  it("buys a batch recipe once per cook and skips leftovers", () => {
    expect(Object.fromEntries(weekCooks(p, 1))).toEqual({ batch: 2, din: 1 });
  });
  it("merges same ingredients, sums metric amounts and counts the rest", () => {
    const items = buildGroceries(p, 1).flatMap((s) => s.items);
    expect(items.find((i) => i.key === "ground turkey")?.amount).toBe("1 kg");
    expect(items.find((i) => i.key === "onion")?.amount).toBe("×3");
    expect(items.find((i) => i.key === "fruit:apple")?.name).toBe("Apples ×2");
  });
});

describe("personal swaps", () => {
  const salmon = recipe({
    name: "Salmon tray", ingredients: ["150 g salmon fillet", "1 lemon"],
    notes: [{ label: "Swap for fish allergy", text: "use a 150 g chicken breast." }, { label: "Keeps", text: "2 days." }],
  });
  const swaps = [{ avoid: "Fish (allergy), salmon, tuna, cod or haddock", swap_in: "Chicken breast." }, { avoid: "Eggs (allergy)", swap_in: "Flax egg" }];
  it("applies a recipe allergy note when the member has that allergy", () => {
    const s = recipeSwaps(salmon, swaps, ["Fish"], []);
    expect(s.allergy).toHaveLength(1);
    expect(allergyBanner(s.allergy[0]!)).toBe("Swapped for you: Use a 150 g chicken breast, because of your fish allergy.");
    expect([...s.usedNotes]).toEqual([0]);
    expect(recipeSwaps(salmon, swaps, ["Dairy"], []).allergy).toHaveLength(0);
  });
  it("falls back to the plan's allergy row only when the recipe has the allergen", () => {
    const eggy = recipe({ ingredients: ["2 eggs"] });
    expect(recipeSwaps(eggy, swaps, ["Eggs"], []).allergy[0]?.text).toBe("Flax egg");
    expect(recipeSwaps(recipe({ ingredients: ["rice"] }), swaps, ["Eggs"], []).allergy).toHaveLength(0);
  });
  it("matches dislikes by word, singular or plural, when the recipe uses them", () => {
    expect(mentions("Sweet potatoes, diced", "Sweet potato")).toBe(true);
    expect(mentions("cod or haddock", "Salmon")).toBe(false);
    const s = recipeSwaps(salmon, swaps, [], ["Salmon"]);
    expect(dislikeBanner(s.dislike[0]!)).toBe("You said you don't like salmon: Chicken breast.");
    expect(recipeSwaps(recipe({ ingredients: ["rice"] }), swaps, [], ["Salmon"]).dislike).toHaveLength(0);
  });
  it("drops the allergen's lines from groceries and lists the swap", () => {
    const p = plan({ swaps, recipes: [{ ...salmon, slug: "s" }], entries: [{ week: 1, day: 1, slot: "dinner", label: "S", recipe_slug: "s", leftovers: false }] });
    const g = buildGroceries(p, 1, ["Fish"], []);
    expect(g[0]).toEqual({ section: "Swaps for you", items: [{ key: "swap:Use a 150 g chicken breast", name: "Use a 150 g chicken breast", swapNote: "Salmon tray" }] });
    expect(g.flatMap((s) => s.items).some((i) => /salmon fillet/i.test(i.name))).toBe(false);
  });
  it("real plan: Classic Lean week 1 Monday salmon is swapped for a fish allergy", () => {
    const cl = getMealPlanContent("classic-lean")!;
    const r = cl.recipes.find((x) => x.slug === "sheet-pan-salmon-with-broccoli-and-sweet-potato")!;
    expect(recipeSwaps(r, cl.swaps, ["Fish"], ["Salmon"]).allergy[0]?.word).toBe("fish");
  });
});
