import { beforeEach, describe, expect, it, vi } from "vitest";
import { MEAL_PLAN_CATALOG } from "../meal-plans/content.server";
import { buildPublicMealPlan, sharerName } from "../meal-plans/public-meal-plan";
import { setPendingSharedMealPlan, takePendingSharedMealPlan } from "../pending-shared-meal-plan";

const plan = MEAL_PLAN_CATALOG.find((p) => p.slug === "classic-lean")!;
const today = new Date("2026-11-29T12:00:00Z");

describe("public meal plan", () => {
  it("never carries recipes, ingredients, steps, swaps or groceries", () => {
    const dto = buildPublicMealPlan(plan, null);
    const json = JSON.stringify(dto);
    for (const key of ["recipes", "ingredients", "steps", "swaps", "groceries", "entries", "details", "recipe_slug"]) expect(json).not.toContain(`"${key}"`);
    for (const r of plan.recipes.slice(0, 5)) for (const ing of r.ingredients) expect(json).not.toContain(ing);
    expect(Object.keys(dto).sort()).toEqual(["avgKcal", "avgNetCarbs", "avgProtein", "goals", "meals", "name", "primaryDiet", "sharerFirstName", "slug", "snacks", "sortOrder", "summary", "usesNetCarbs", "weeks"]);
    expect(dto.meals.length).toBe(3);
    expect(dto.snacks.length).toBe(2);
  });
  it("shows the sharer only for an adult on the new version", () => {
    expect(sharerName({ name: "José Togbe", birthday: "1990-01-01", app_version: "new" }, today)).toBe("José");
    expect(sharerName({ name: "Teen Kid", birthday: "2012-01-01", app_version: "new" }, today)).toBeNull();
    expect(sharerName({ name: "Old Timer", birthday: "1990-01-01", app_version: "classic" }, today)).toBeNull();
    expect(sharerName({ name: "No Birthday", birthday: null, app_version: "new" }, today)).toBeNull();
    expect(sharerName(null, today)).toBeNull();
  });
});

describe("pending shared meal plan", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  it("opens once", () => {
    setPendingSharedMealPlan("classic-lean");
    expect(takePendingSharedMealPlan()).toBe("classic-lean");
    expect(takePendingSharedMealPlan()).toBeNull();
  });
  it("expires after 24 hours", () => {
    setPendingSharedMealPlan("classic-lean", 0);
    expect(takePendingSharedMealPlan(86_400_001)).toBeNull();
  });
});
