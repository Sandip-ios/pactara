import { describe, expect, it } from "vitest";
import { mealBackTarget } from "../meal-plan-back";

describe("mealBackTarget", () => {
  it("entered directly on a day goes to the overview of that week", () => {
    expect(mealBackTarget({ view: "day", week: 3, day: 2 }, 3, 2)).toEqual({ kind: "replace", search: { week: 3 } });
  });
  it("came from the overview goes back through history", () => {
    expect(mealBackTarget({ view: "day", week: 3, day: 2, from: "plan" }, 3, 2)).toEqual({ kind: "history" });
  });
  it("recipe opened directly goes to its day", () => {
    expect(mealBackTarget({ view: "recipe", week: 2, day: 5 }, 2, 5)).toEqual({ kind: "replace", search: { view: "day", week: 2, day: 5 } });
  });
  it("recipe opened from its day goes back through history", () => {
    expect(mealBackTarget({ view: "recipe", week: 2, day: 5, from: "plan" }, 2, 5)).toEqual({ kind: "history" });
  });
});
