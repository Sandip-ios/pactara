import { describe, expect, it } from "vitest";
import { activeMealsToday, mealGoalChips, type MealDiscoverData } from "../meal-discover";
import { DISCOVER_TABS, heroCards, heroLink, heroState, openingTab, planProgress, topPlanRows } from "../discover-for-you";

describe("hero card state", () => {
  it("on a plan beats a saved quiz, which beats the quiz invite", () => {
    expect(heroState(true, true)).toBe("continue");
    expect(heroState(true, false)).toBe("continue");
    expect(heroState(false, true)).toBe("match");
    expect(heroState(false, false)).toBe("quiz");
  });
});

describe("hero card order", () => {
  const kinds = (workout: Parameters<typeof heroCards>[0]["workout"], meal: Parameters<typeof heroCards>[0]["meal"]) =>
    heroCards({ workout, meal }).map((c) => `${c.kind}:${c.state}`);

  it("the plan the person is on comes first", () => {
    expect(kinds("match", "continue")).toEqual(["meal:continue", "workout:match"]);
    expect(kinds("quiz", "continue")).toEqual(["meal:continue", "workout:quiz"]);
    expect(kinds("continue", "match")).toEqual(["workout:continue", "meal:match"]);
    expect(kinds("continue", "quiz")).toEqual(["workout:continue", "meal:quiz"]);
  });
  it("on both plans: workout first", () => {
    expect(kinds("continue", "continue")).toEqual(["workout:continue", "meal:continue"]);
  });
  it("on neither plan: workout first, whatever the quiz states", () => {
    expect(kinds("quiz", "quiz")).toEqual(["workout:quiz", "meal:quiz"]);
    expect(kinds("quiz", "match")).toEqual(["workout:quiz", "meal:match"]);
    expect(kinds("match", "quiz")).toEqual(["workout:match", "meal:quiz"]);
    expect(kinds("match", "match")).toEqual(["workout:match", "meal:match"]);
  });
  it("meal plans off: only the workout card", () => {
    expect(kinds("match", null)).toEqual(["workout:match"]);
  });
});

describe("link under the hero", () => {
  it("follows the visible card", () => {
    expect(heroLink("workout", "continue")).toEqual({ label: "See full plan", target: "plan" });
    expect(heroLink("meal", "continue")).toEqual({ label: "Groceries", target: "groceries" });
    expect(heroLink("workout", "match")).toEqual({ label: "Retake workout quiz", target: "retake" });
    expect(heroLink("meal", "match")).toEqual({ label: "Retake meal quiz", target: "retake" });
  });
  it("the quiz card has no link", () => {
    expect(heroLink("workout", "quiz")).toBeNull();
    expect(heroLink("meal", "quiz")).toBeNull();
    expect(heroCards({ workout: "quiz", meal: "quiz" }).map((c) => c.link)).toEqual([null, null]);
  });
});

describe("tabs", () => {
  it("has the four tabs in order", () => {
    expect(DISCOVER_TABS.map((t) => t.label)).toEqual(["For you", "Plans", "Meals", "Workouts"]);
  });
  it("opens the remembered tab; a legacy ?tab= link wins", () => {
    expect(openingTab(undefined, "meals")).toBe("meals");
    expect(openingTab("plans", "meals")).toBe("plans");
    expect(openingTab("crews", "workouts")).toBe("workouts");
  });
});

describe("plan rows on For you", () => {
  const plans = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  it("numbers the rows only when all three have real starts", () => {
    expect(topPlanRows(plans, { d: 9, b: 4, a: 1 })).toEqual({ ranked: true, plans: [{ id: "d" }, { id: "b" }, { id: "a" }] });
  });
  it("otherwise shows the first three in catalog order, unnumbered", () => {
    expect(topPlanRows(plans, { d: 9, b: 4 })).toEqual({ ranked: false, plans: [{ id: "a" }, { id: "b" }, { id: "c" }] });
    expect(topPlanRows(plans, {})).toEqual({ ranked: false, plans: [{ id: "a" }, { id: "b" }, { id: "c" }] });
  });
  it("ties keep catalog order", () => {
    expect(topPlanRows(plans, { a: 2, b: 2, c: 2, d: 2 }).plans.map((p) => p.id)).toEqual(["a", "b", "c"]);
  });
});

describe("plan progress", () => {
  it("counts against weeks times days a week and never overflows", () => {
    expect(planProgress({ weeks: 8, daysPerWeek: 3, workoutsDone: 6 })).toEqual({ line: "6 of 24 workouts done", fraction: 0.25 });
    expect(planProgress({ weeks: 4, daysPerWeek: 3, workoutsDone: 40 })).toEqual({ line: "12 of 12 workouts done", fraction: 1 });
  });
});

describe("meal hero and goal chips", () => {
  const plan = { slug: "classic-build", name: "Classic Build", coverUrl: null, weeks: 4, daysPerWeek: 7, goals: ["build-muscle"], diets: ["classic"], primaryDiet: "classic", freeFrom: [], freeFromWithSwaps: [], ingredients: [], rhythms: [], tags: [], sortOrder: 2, dinners: [] };
  const data = {
    plans: [plan], teen: false, answers: {}, active: { slug: "classic-build", startedOn: "2026-12-14" },
    activeMeals: [
      { week: 1, day: 5, slot: "dinner", label: "Baked chicken" },
      { week: 1, day: 5, slot: "breakfast", label: "Eggs and toast" },
      { week: 1, day: 4, slot: "lunch", label: "Yesterday's lunch" },
    ],
  } as unknown as MealDiscoverData;
  it("shows today's meals in breakfast, lunch, dinner order and leaves out an empty slot", () => {
    // 2026-12-18 is a Friday: week 1, day 5 of a plan started on Monday the 14th.
    const today = activeMealsToday(data, "2026-12-18");
    expect(today?.week).toBe(1);
    expect(today?.day).toBe(5);
    expect(today?.meals).toEqual([
      { slot: "breakfast", title: "Breakfast", label: "Eggs and toast" },
      { slot: "dinner", title: "Dinner", label: "Baked chicken" },
    ]);
  });
  it("no active meal plan: nothing to show", () => {
    expect(activeMealsToday({ ...data, active: null }, "2026-12-18")).toBeNull();
  });
  it("only goals that a plan really has become chips", () => {
    expect(mealGoalChips([{ goals: ["eat-healthier", "lose-fat"] }]).map((c) => c.label)).toEqual(["Lose fat", "Eat healthier"]);
    expect(mealGoalChips([{ goals: ["lose_fat"] }])).toEqual([]);
  });
});
