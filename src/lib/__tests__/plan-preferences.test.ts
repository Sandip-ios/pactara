import { describe, expect, it } from "vitest";
import { EMPTY_PLAN_ANSWERS } from "../meal-quiz";
import { preferenceGroups } from "../plan-preferences";

const goals = (answers: typeof EMPTY_PLAN_ANSWERS) => preferenceGroups(answers)[0]?.rows;

describe("Plan preferences independent goals", () => {
  it("keeps matching goals in one workout-editable row", () => {
    const rows = goals({ ...EMPTY_PLAN_ANSWERS, workout_goal: "muscle", meal_goal: "build-muscle" });
    expect(rows).toHaveLength(1);
    expect(rows?.[0]?.target).toMatchObject({ quiz: "workout", step: 1 });
  });

  it("keeps a single answered quiz in one row", () => {
    expect(goals({ ...EMPTY_PLAN_ANSWERS, workout_goal: "run" })).toHaveLength(1);
    const rows = goals({ ...EMPTY_PLAN_ANSWERS, meal_goal: "eat-healthier" });
    expect(rows).toHaveLength(1);
    expect(rows?.[0]?.target).toEqual({ quiz: "meal", step: 1 });
  });

  it("exposes differing goals through their own editors", () => {
    const rows = goals({ ...EMPTY_PLAN_ANSWERS, workout_goal: "run", meal_goal: "eat-healthier" });
    expect(rows).toHaveLength(2);
    expect(rows?.[0]).toMatchObject({ value: "Run", target: { quiz: "workout", step: 1, search: { goal: "run" } } });
    expect(rows?.[1]).toMatchObject({ value: "Eat healthier", target: { quiz: "meal", step: 1 } });
  });
});