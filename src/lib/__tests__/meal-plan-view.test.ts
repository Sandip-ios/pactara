import { describe, expect, it } from "vitest";
import { getMealPlanContent } from "../meal-plans/content.server";
import {
  allergyBanner, buildGroceries, buildGroceryList, ingredientSwap, leadingCount, dailyAverages, dayTotals, dislikeBanner, mentions, mondayOf, parseIngredient, planDate, planToday, recipeSwaps, weekCooks,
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
    expect(items.find((i) => i.key === "onion")?.amount).toBe("×4");
    expect(items.find((i) => i.key === "apple")).toMatchObject({ name: "Apple", amount: "×2" });
  });
  it("parses leading counts with fractions", () => {
    expect(leadingCount("½ onion")).toBe(0.5);
    expect(leadingCount("¼ red onion")).toBe(0.25);
    expect(leadingCount("¾ cup oats")).toBe(0.75);
    expect(leadingCount("1½ bell peppers")).toBe(1.5);
    expect(leadingCount("1 1/2 onions")).toBe(1.5);
    expect(leadingCount("2 bell peppers")).toBe(2);
    expect(leadingCount("Salt")).toBeUndefined();
  });
  it("sums counts per ingredient, singular and plural merged, rounded up", () => {
    const q = plan({
      recipes: [recipe({ slug: "a", ingredients: ["½ onion, diced", "½ onion", "1 onion", "¼ onion", "1 bell pepper", "2 bell peppers, sliced", "½ red bell pepper"] })],
      entries: [{ week: 1, day: 1, slot: "dinner", label: "A", recipe_slug: "a", leftovers: false }],
    });
    const items = buildGroceries(q, 1).flatMap((s) => s.items);
    expect(items.find((i) => i.key === "onion")?.amount).toBe("×3");
    expect(items.find((i) => i.key === "bell pepper")?.amount).toBe("×3");
  });
  it("lists fruit snacks in singular and merges berries at 150 g each", () => {
    const q = plan({
      recipes: [recipe({ slug: "a", ingredients: ["150 g mixed berries", "100 g frozen berries"] })],
      entries: [
        { week: 1, day: 1, slot: "dinner", label: "A", recipe_slug: "a", leftovers: false },
        { week: 1, day: 1, slot: "snack1", label: "Pear", recipe_slug: null, leftovers: false },
        { week: 1, day: 2, slot: "snack1", label: "Berries", recipe_slug: null, leftovers: false },
      ],
    });
    const produce = buildGroceries(q, 1).find((s) => s.section === "Produce")!.items;
    expect(produce.find((i) => i.key === "pear")).toMatchObject({ name: "Pear", amount: "×1" });
    expect(produce.filter((i) => /berr/i.test(i.name))).toEqual([{ key: "berries", name: "Berries", amount: "400 g" }]);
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
    const g = buildGroceryList(p, 1, ["Fish"], []);
    expect(g.swaps).toEqual([{ key: "allergy:use a 150 g chicken breast", text: "Use a 150 g chicken breast", recipes: ["Salmon tray"] }]);
    expect(g.sections.some((s) => s.section === "Swaps for you")).toBe(false);
    expect(g.sections.flatMap((s) => s.items).some((i) => /salmon fillet/i.test(i.name))).toBe(false);
  });
  it("combines identical swaps across recipes and lists one row per disliked food", () => {
    const other = { ...salmon, slug: "t", name: "Salmon bowl" };
    const p = plan({ swaps, recipes: [{ ...salmon, slug: "s" }, other], entries: [
      { week: 1, day: 1, slot: "dinner", label: "S", recipe_slug: "s", leftovers: false },
      { week: 1, day: 2, slot: "dinner", label: "T", recipe_slug: "t", leftovers: false },
    ] });
    expect(buildGroceryList(p, 1, ["Fish"], ["Salmon"]).swaps).toEqual([
      { key: "allergy:use a 150 g chicken breast", text: "Use a 150 g chicken breast", recipes: ["Salmon tray", "Salmon bowl"] },
      { key: "dislike:salmon", text: "You don't like salmon: Chicken breast", recipes: ["Salmon tray", "Salmon bowl"] },
    ]);
  });
  it("marks only the ingredient lines a swap applies to", () => {
    const a = recipeSwaps(salmon, swaps, ["Fish"], []);
    expect(ingredientSwap("150 g salmon fillet", a)).toBe("Use a 150 g chicken breast");
    expect(ingredientSwap("1 lemon", a)).toBeNull();
    const d = recipeSwaps(salmon, swaps, [], ["Salmon"]);
    expect(ingredientSwap("150 g salmon fillet", d)).toBe("Chicken breast.");
  });
  it("real plan: Classic Lean week 1 Monday salmon is swapped for a fish allergy", () => {
    const cl = getMealPlanContent("classic-lean")!;
    const r = cl.recipes.find((x) => x.slug === "sheet-pan-salmon-with-broccoli-and-sweet-potato")!;
    expect(recipeSwaps(r, cl.swaps, ["Fish"], ["Salmon"]).allergy[0]?.word).toBe("fish");
  });
});
