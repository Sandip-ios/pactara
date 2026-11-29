import { describe, expect, it } from "vitest";
import { mealDaySubtext, mealEatingEnabled } from "../meal-plans/week-view";
import type { MealPlanEntry } from "../meal-plans/types";

const entries: MealPlanEntry[] = ["breakfast", "lunch", "dinner", "snack1", "snack2"].map((slot) => ({
  week: 1, day: 1, slot: slot as MealPlanEntry["slot"], label: "Apple", recipe_slug: null, leftovers: false,
}));
const plan = { entries, recipes: [] };
const eaten = [{ eaten_on: "2026-11-23", slot: "breakfast" as const }, { eaten_on: "2026-11-23", slot: "snack1" as const }];

describe("meal week rows", () => {
  it("shows derived meal/snack counts and calories before starting, not old ticks", () => {
    expect(mealDaySubtext(plan, 1, 1, null, "2026-11-23", "2026-11-29", eaten)).toBe("3 meals + 2 snacks · 400 cal");
  });
  it("derives singular counts and omits absent snacks", () => {
    expect(mealDaySubtext({ ...plan, entries: entries.slice(0, 1) }, 1, 1, null, "2026-11-23", "2026-11-29", [])).toBe("1 meal · 80 cal");
  });
  it("shows date-specific eaten counts for past days and today", () => {
    expect(mealDaySubtext(plan, 1, 1, "2026-11-23", "2026-11-23", "2026-11-29", eaten)).toBe("2 of 5 eaten");
    expect(mealDaySubtext(plan, 1, 1, "2026-11-23", "2026-11-23", "2026-11-23", eaten)).toBe("2 of 5 eaten");
    expect(mealDaySubtext(plan, 1, 1, "2026-11-23", "2026-11-24", "2026-11-29", eaten)).toBe("0 of 5 eaten");
  });
  it("shows counts and calories for future days even if ticks exist", () => {
    expect(mealDaySubtext(plan, 1, 1, "2026-11-23", "2026-11-23", "2026-11-22", eaten)).toBe("3 meals + 2 snacks · 400 cal");
  });
  it("ignores duplicate and unrelated slots", () => {
    expect(mealDaySubtext({ ...plan, entries: entries.slice(0, 1) }, 1, 1, "2026-11-23", "2026-11-23", "2026-11-29", [...eaten, ...eaten])).toBe("1 of 1 eaten");
  });
  it("hides day checks, progress and recipe actions until started", () => {
    expect(mealEatingEnabled(null)).toBe(false);
    expect(mealEatingEnabled("2026-11-23")).toBe(true);
  });
});