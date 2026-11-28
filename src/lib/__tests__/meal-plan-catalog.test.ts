import { describe, expect, it } from "vitest";
import { MEAL_PLAN_CATALOG, getMealPlanContent } from "../meal-plans/content.server";

describe("meal plan catalog", () => {
  it("has 15 plans, 722 recipes and 140 entries per plan", () => {
    expect(MEAL_PLAN_CATALOG).toHaveLength(15);
    expect(MEAL_PLAN_CATALOG.reduce((n, p) => n + p.recipes.length, 0)).toBe(722);
    expect(MEAL_PLAN_CATALOG.reduce((n, p) => n + p.entries.length, 0)).toBe(2100);
    for (const p of MEAL_PLAN_CATALOG) expect(p.entries).toHaveLength(140);
  });

  it("has unique recipe slugs per plan and valid entry references", () => {
    for (const p of MEAL_PLAN_CATALOG) {
      const slugs = p.recipes.map((r) => r.slug);
      expect(new Set(slugs).size).toBe(slugs.length);
      const bySlug = new Map(p.recipes.map((r) => [r.slug, r]));
      for (const e of p.entries) {
        if (e.recipe_slug !== null) expect(bySlug.has(e.recipe_slug), `${p.slug}:${e.recipe_slug}`).toBe(true);
        if (e.leftovers) expect(bySlug.get(e.recipe_slug ?? "")?.meal, `${p.slug} leftovers`).toBe("dinner");
      }
    }
  });

  it("looks plans up by slug", () => {
    expect(getMealPlanContent("keto-lean")?.name).toBe("Keto Lean");
    expect(getMealPlanContent("nope")).toBeNull();
  });
});
