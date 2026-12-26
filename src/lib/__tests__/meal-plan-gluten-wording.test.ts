import { describe, expect, it } from "vitest";
import { MEAL_PLAN_CATALOG } from "../meal-plans/content.server";
import { ingredientSwap, recipeSwaps } from "../meal-plans/plan-view";
import type { MealRecipe } from "../meal-plans/types";

const oatRecipe: MealRecipe = {
  slug: "oat-recipe",
  name: "Oat recipe",
  sort_order: 0,
  meal: "breakfast",
  servings: 1,
  servings_note: null,
  time: "5 min",
  kcal: 100,
  protein_g: 2,
  carbs_g: 15,
  fat_g: 2,
  net_carbs_g: null,
  per_serving: false,
  ingredients: ["250 ml (1 cup) unsweetened gluten-free oat milk"],
  steps: [],
  notes: [],
};

const previousOatWording = (text: string) => text
  .replace(/unsweetened gluten-free oat milk/gi, "unsweetened oat milk")
  .replace(/gluten-free chocolate oat milk/gi, "chocolate oat milk")
  .replace(/gluten-free oat (milk|yogurt|cream)/gi, "oat $1");
const comparable = (text: string) => previousOatWording(text).toLowerCase();

function expectQualifiedOatProducts(text: string, context: string) {
  for (const match of text.matchAll(/\boat (?:milk|yogurt|cream)\b/gi)) {
    const before = text.slice(0, match.index ?? 0);
    const direct = /gluten-free\s+(?:chocolate\s+)?$/i.test(before);
    const coordinated = /gluten-free\s+(?:chocolate\s+)?oat (?:milk|yogurt|cream)\s+or\s+$/i.test(before);
    expect(direct || coordinated, `${context}: ${text}`).toBe(true);
  }
}

describe("gluten-free oat wording", () => {
  it("does not treat gluten-free oat milk as gluten for a gluten allergy", () => {
    const swaps = recipeSwaps(oatRecipe, [{ avoid: "Gluten (allergy): wheat, barley and rye", swap_in: "Rice milk" }], ["Gluten"], []);
    expect(swaps.allergy).toEqual([]);
    expect(ingredientSwap(oatRecipe.ingredients[0]!, swaps)).toBeNull();
  });

  it("qualifies every oat product in ingredients, notes and swaps of gluten-free plans", () => {
    for (const plan of MEAL_PLAN_CATALOG.filter((p) => p.free_from.includes("Gluten"))) {
      for (const recipe of plan.recipes) {
        recipe.ingredients.forEach((text, i) => expectQualifiedOatProducts(text, `${plan.slug}/${recipe.slug}/ingredient-${i}`));
        recipe.notes.forEach((note, i) => expectQualifiedOatProducts(note.text, `${plan.slug}/${recipe.slug}/note-${i}`));
      }
      plan.swaps.forEach((swap, i) => expectQualifiedOatProducts(swap.swap_in, `${plan.slug}/swap-${i}`));
    }
  });

  it("keeps allergy and dislike swap results equivalent to the previous wording", () => {
    for (const plan of MEAL_PLAN_CATALOG) {
      const oldSwaps = plan.swaps.map((swap) => ({ ...swap, swap_in: previousOatWording(swap.swap_in) }));
      for (const recipe of plan.recipes) {
        const oldRecipe: MealRecipe = {
          ...recipe,
          ingredients: recipe.ingredients.map(previousOatWording),
          notes: recipe.notes.map((note) => ({ ...note, text: previousOatWording(note.text) })),
        };
        for (const allergy of ["Gluten", "Dairy", "Soy"]) {
          for (const dislikes of [[], ["Coconut"]]) {
            const current = recipeSwaps(recipe, plan.swaps, [allergy], dislikes);
            const previous = recipeSwaps(oldRecipe, oldSwaps, [allergy], dislikes);
            const context = `${plan.slug}/${recipe.slug}/${allergy}/${dislikes.join(",")}`;
            expect({
              allergy: current.allergy.map((s) => ({ ...s, text: comparable(s.text) })),
              dislike: current.dislike.map((s) => ({ ...s, text: comparable(s.text) })),
              usedNotes: [...current.usedNotes],
            }, context).toEqual({
              allergy: previous.allergy.map((s) => ({ ...s, text: comparable(s.text) })),
              dislike: previous.dislike.map((s) => ({ ...s, text: comparable(s.text) })),
              usedNotes: [...previous.usedNotes],
            });
            recipe.ingredients.forEach((line, i) => {
              expect(comparable(ingredientSwap(line, current) ?? ""), `${context}/ingredient-${i}`)
                .toBe(comparable(ingredientSwap(oldRecipe.ingredients[i]!, previous) ?? ""));
            });
          }
        }
      }
    }
  });
});
