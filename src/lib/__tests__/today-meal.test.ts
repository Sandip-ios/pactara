import { describe, expect, it } from "vitest";
import { todayMeal } from "@/lib/today-meal";
import type { MealPlanEntry } from "@/lib/meal-plans/types";

const entry = (day: number, slot: MealPlanEntry["slot"]): MealPlanEntry => ({ week: 1, day, slot, label: slot, recipe_slug: null, leftovers: false });
const plan = { slug: "p", name: "P", weeks: 4, entries: [entry(1, "breakfast"), entry(1, "lunch"), entry(1, "dinner"), entry(2, "lunch")] };

describe("todayMeal", () => {
  // 2026-11-30 is a Monday (day 1)
  it("counts the meals in today's plan day and today's ticks", () => {
    expect(todayMeal(plan, null, "2026-11-30", "2026-11-30", ["breakfast", "dinner"])).toMatchObject({ week: 1, day: 1, eaten: 2, total: 3 });
  });
  it("ignores ticks for slots not in today's day", () => {
    expect(todayMeal(plan, null, "2026-11-30", "2026-12-01", ["breakfast", "lunch"])).toMatchObject({ day: 2, eaten: 1, total: 1 });
  });
});
