import { describe, expect, it } from "vitest";
import { barPercent, getStartedView, mealProgress, workoutProgress, type GetStartedInput } from "./get-started";

const base: GetStartedInput = {
  rows: ["workout", "meal", "how"], mealsOn: true,
  workout: { plan: null, priorPlan: false, match: null, answered: 0, next: {} },
  meal: { plan: null, priorPlan: false, match: null, answered: 0, total: 5, next: {} },
  howDone: false, hidden: false, allDoneShown: false,
};
const card = (i: GetStartedInput) => { const v = getStartedView(i); if (v.kind !== "card") throw new Error(v.kind); return v; };

describe("Get started card", () => {
  it("default shows 3 rows, 0 of 3, 4% sliver", () => {
    const v = card(base);
    expect(v.rows.map((r) => r.subtitle)).toEqual(["4 quick questions to find your match", "5 quick questions about how you eat", "4 quick things to know"]);
    expect([v.done, v.total, v.barPercent]).toEqual([0, 3, 4]);
  });
  it("meal plans off hides the meal row and counts to 2", () => {
    const v = card({ ...base, mealsOn: false });
    expect(v.rows.map((r) => r.key)).toEqual(["workout", "how"]);
    expect(v.total).toBe(2);
  });
  it("partly answered workout quiz resumes at the next question", () => {
    const p = workoutProgress({ workout_goal: "muscle", experience: "new", equipment: null, days: null });
    expect(p).toEqual({ answered: 2, next: { step: 3, goal: "muscle", exp: "new" } });
    expect(card({ ...base, workout: { ...base.workout, ...p } }).rows[0]!.subtitle).toBe("2 of 4 answered · Keep going");
  });
  it("finished quiz shows the match; started plan is done and points at the Today card", () => {
    expect(card({ ...base, workout: { ...base.workout, match: { name: "Strong Start", search: {} } } }).rows[0]!.subtitle).toBe("Your match is ready: Strong Start");
    const v = card({ ...base, workout: { ...base.workout, plan: { slug: "s", name: "Strong Start", week: 2, weeks: 6, active: true } } });
    expect(v.rows[0]).toMatchObject({ title: "Strong Start", subtitle: "Started · It's on your Today card", done: true });
    expect([v.done, v.barPercent]).toEqual([1, 33]);
  });
  it("started meal plan is done with the Started line", () => {
    const v = card({ ...base, meal: { ...base.meal, plan: { slug: "m", name: "High Protein" } } });
    expect(v.rows[1]).toMatchObject({ title: "High Protein", subtitle: "Started · It's on your Today card", done: true });
  });
  it("meal count uses the real question number", () => {
    expect(mealProgress({ meal_goal: null, diet: "vegan", allergies: null, restrictions: null, dislikes: null, meal_rhythm: null }, "build-muscle")).toMatchObject({ answered: 1, total: 4 });
    expect(mealProgress({ meal_goal: "lose-fat", diet: null, allergies: null, restrictions: null, dislikes: null, meal_rhythm: null }, undefined)).toMatchObject({ answered: 1, total: 5 });
  });
  it("how it works done says Done", () => {
    expect(card({ ...base, howDone: true }).rows[2]).toMatchObject({ subtitle: "Done", done: true });
  });
  it("all done shows You're all set once, then nothing", () => {
    const all = { ...base, mealsOn: false, howDone: true, workout: { ...base.workout, priorPlan: true } };
    expect(getStartedView(all).kind).toBe("all-set");
    expect(getStartedView({ ...all, allDoneShown: true }).kind).toBe("none");
  });
  it("hidden shows nothing", () => {
    expect(getStartedView({ ...base, hidden: true }).kind).toBe("none");
  });
  it("bar is done/total", () => { expect(barPercent(2, 3)).toBe(67); });
});
