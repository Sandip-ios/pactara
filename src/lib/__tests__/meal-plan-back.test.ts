import { describe, expect, it } from "vitest";
import { mealBackTarget, type MealBackView } from "../meal-plan-back";

const VIEWS: (MealBackView | undefined)[] = [undefined, "overview", "day", "recipe", "groceries"];

describe("mealBackTarget", () => {
  it.each(VIEWS)("with a previous screen, %s goes back through history", (view) => {
    expect(mealBackTarget(view, 3, 2, true)).toEqual({ kind: "history" });
  });

  describe("cold start, no previous screen", () => {
    it("recipe goes up to its day", () => {
      expect(mealBackTarget("recipe", 2, 5, false)).toEqual({ kind: "replace", search: { view: "day", week: 2, day: 5 } });
    });
    it("groceries goes up to its day", () => {
      expect(mealBackTarget("groceries", 2, 1, false)).toEqual({ kind: "replace", search: { view: "day", week: 2, day: 1 } });
    });
    it("day goes up to that week's overview", () => {
      expect(mealBackTarget("day", 3, 2, false)).toEqual({ kind: "replace", search: { week: 3 } });
    });
    it.each([undefined, "overview"] as const)("overview (%s) goes Home", (view) => {
      expect(mealBackTarget(view, 3, 2, false)).toEqual({ kind: "home" });
    });
    it("repeated Back walks recipe → day → overview → Home and stops", () => {
      const seen: string[] = [];
      let view: MealBackView | undefined = "recipe";
      for (let i = 0; i < 10; i++) {
        seen.push(view ?? "overview");
        const t = mealBackTarget(view, 2, 5, false);
        if (t.kind !== "replace") { seen.push(t.kind); break; }
        view = t.search.view;
      }
      expect(seen).toEqual(["recipe", "day", "overview", "home"]);
    });
  });
});
