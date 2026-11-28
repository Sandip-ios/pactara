import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  carriedMealGoal, carriedWorkoutGoal, cleanDislikes, hiddenFoods, joinAvoid, matchMealPlans, mealDietOptions, mealDroppedNote,
  mealGoalOptions, mealMetaLine, mealProgress, mealQuestionCount, mealRhythmOptions, splitAvoid, teenSafe, teenViolation,
  toggleMealRestriction, visibleFoods, workoutGoalPreselect, EMPTY_PLAN_ANSWERS, type MealAnswers, type MealPlan,
} from "../meal-quiz";
import { parseMealPlansParam, resolveMealPlans } from "../meal-flag";
import { preferenceGroups } from "../plan-preferences";

const plan = (slug: string, o: Partial<MealPlan> = {}): MealPlan => ({
  slug, name: slug, coverUrl: null, weeks: 4, daysPerWeek: 7, goals: ["lose-fat"], diets: ["classic"], freeFrom: [], ingredients: [],
  primaryDiet: "classic", freeFromWithSwaps: o.freeFrom ?? [], rhythms: ["3-meals"], tags: [], sortOrder: 0, ...o,
});
const ans = (o: Partial<MealAnswers> = {}): MealAnswers => ({ goal: "lose-fat", diet: "classic", allergies: [], restrictions: [], dislikes: [], rhythm: "3-meals", ...o });

describe("meal plan matching", () => {
  it("diet is a hard filter and never dropped", () => {
    expect(matchMealPlans([plan("a", { diets: ["vegan"] })], ans())).toBeNull();
  });
  it("allergies and restrictions are hard filters and never dropped", () => {
    const plans = [plan("a", { freeFrom: ["Peanuts"] }), plan("b", { freeFrom: ["Peanuts", "Halal"] })];
    expect(matchMealPlans(plans, ans({ allergies: ["Peanuts"], restrictions: ["Halal"] }))?.best.plan.slug).toBe("b");
    expect(matchMealPlans([plans[0]!], ans({ allergies: ["Peanuts"], restrictions: ["Halal"], goal: undefined, rhythm: undefined }))).toBeNull();
  });
  it("drops meal rhythm first, then goal", () => {
    const r1 = matchMealPlans([plan("a", { rhythms: ["2-meals"] })], ans());
    expect(r1?.dropped).toEqual(["rhythm"]);
    const r2 = matchMealPlans([plan("a", { rhythms: ["2-meals"], goals: ["build-muscle"] })], ans());
    expect(r2?.dropped).toEqual(["rhythm", "goal"]);
    const both = matchMealPlans([plan("a", { rhythms: ["2-meals"] }), plan("b", { goals: ["build-muscle"] })], ans());
    expect(both?.best.plan.slug).toBe("a");
    expect(both?.dropped).toEqual(["rhythm"]);
  });
  it("dislikes only lower rank", () => {
    const plans = [plan("a", { ingredients: ["Mushrooms"], sortOrder: 0 }), plan("b", { sortOrder: 1 })];
    const r = matchMealPlans(plans, ans({ dislikes: ["Mushrooms"] }));
    expect(r?.best.plan.slug).toBe("b");
    expect(r?.also.map((x) => x.plan.slug)).toEqual(["a"]);
  });
  it("returns null (empty state) on an empty catalog", () => {
    expect(matchMealPlans([], ans())).toBeNull();
  });
  it("dropped note uses the workout quiz wording", () => {
    expect(mealDroppedNote(["rhythm"], ans())).toBe("No plan matched 3 meals too, so we left that filter off.");
    expect(mealDroppedNote(["rhythm", "goal"], ans())).toBe("No plan matched 3 meals or Lose fat too, so we left those filters off.");
  });
  it("meta line shows weeks and days only", () => {
    expect(mealMetaLine(plan("a"))).toBe("4 weeks · 7 days a week");
  });
});

describe("shared goal carry rules", () => {
  it("only Build muscle and Lose fat carry, both ways", () => {
    expect(carriedMealGoal("muscle")).toBe("build-muscle");
    expect(carriedMealGoal("fat_loss")).toBe("lose-fat");
    for (const g of ["glutes", "strength", "beginner", "run", "mobility"] as const) expect(carriedMealGoal(g)).toBeUndefined();
    expect(carriedWorkoutGoal("build-muscle")).toBe("muscle");
    expect(carriedWorkoutGoal("lose-fat")).toBe("fat_loss");
    expect(carriedWorkoutGoal("eat-healthier")).toBeUndefined();
    expect(carriedWorkoutGoal("fuel-training")).toBeUndefined();
  });
  it("card says 4 questions when the goal carries, 5 when it doesn't", () => {
    expect(mealQuestionCount("muscle")).toBe(4);
    expect(mealQuestionCount("strength")).toBe(5);
  });
  it("carried progress shows 4 segments starting at 1", () => {
    expect(mealProgress(2, true)).toEqual({ question: 1, total: 4 });
    expect(mealProgress(2, false)).toEqual({ question: 2, total: 5 });
  });
  it("workout goal preselects the meal goal only when the meal quiz came first", () => {
    expect(workoutGoalPreselect({ workout_goal: null, meal_goal: "build-muscle" })).toBe("muscle");
    expect(workoutGoalPreselect({ workout_goal: null, meal_goal: "eat-healthier" })).toBeUndefined();
    expect(workoutGoalPreselect({ workout_goal: "run", meal_goal: "lose-fat" })).toBeUndefined();
  });
});

describe("under 18", () => {
  it("limits goal, diet and rhythm options", () => {
    expect(mealGoalOptions(true).map((o) => o.value)).toEqual(["eat-healthier", "fuel-training"]);
    expect(mealDietOptions(true).some((o) => o.value === "keto")).toBe(false);
    expect(mealRhythmOptions(true).some((o) => o.value === "16-8")).toBe(false);
    expect(mealGoalOptions(false)).toHaveLength(4);
  });
  it("never carries a goal a teen can't pick", () => {
    expect(carriedMealGoal("muscle", true)).toBeUndefined();
    expect(mealQuestionCount("muscle", true)).toBe(5);
  });
  it("server check refuses teen-only limits and treats old answers as not set", () => {
    expect(teenViolation({ meal_goal: "lose-fat" }, true)).toBe("goal");
    expect(teenViolation({ diet: "keto" }, true)).toBe("diet");
    expect(teenViolation({ meal_rhythm: "16-8" }, true)).toBe("rhythm");
    expect(teenViolation({ meal_goal: "lose-fat", diet: "keto" }, false)).toBeNull();
    const safe = teenSafe({ ...EMPTY_PLAN_ANSWERS, meal_goal: "build-muscle", diet: "keto", meal_rhythm: "16-8" }, true);
    expect([safe.meal_goal, safe.diet, safe.meal_rhythm]).toEqual([null, null, null]);
  });
});

describe("dislikes conflict hiding", () => {
  it("hides foods ruled out by allergies and restrictions", () => {
    const cases: [string, string[]][] = [
      ["Peanuts", ["Peanut butter"]], ["Fish", ["Salmon", "Tuna"]], ["Shellfish", ["Shrimp"]],
      ["Dairy", ["Cottage cheese", "Greek yogurt"]], ["Soy", ["Tofu"]], ["Halal", ["Pork"]], ["No pork", ["Pork"]],
    ];
    for (const [avoid, foods] of cases) {
      const list = visibleFoods("", [avoid]);
      for (const f of foods) expect(list).not.toContain(f);
    }
    expect(visibleFoods("", [])).toContain("Peanut butter");
    expect(hiddenFoods(["None"]).size).toBe(0);
  });
  it("search respects hiding and stale dislikes are cleaned", () => {
    expect(visibleFoods("sal", ["Fish"])).toEqual([]);
    expect(cleanDislikes(["Salmon", "Olives"], ["Fish"])).toEqual(["Olives"]);
  });
});

describe("answer storage helpers", () => {
  it("None is exclusive", () => {
    expect(toggleMealRestriction(["Peanuts"], "None")).toEqual(["None"]);
    expect(toggleMealRestriction(["None"], "Soy")).toEqual(["Soy"]);
  });
  it("splits and joins allergies and restrictions", () => {
    expect(splitAvoid(["Halal", "Peanuts"])).toEqual({ allergies: ["Peanuts"], restrictions: ["Halal"] });
    expect(splitAvoid(["None"])).toEqual({ allergies: [], restrictions: [] });
    expect(joinAvoid({ allergies: [], restrictions: [] })).toEqual(["None"]);
    expect(joinAvoid({ allergies: null, restrictions: null })).toBeNull();
  });
});

describe("meal_plans_enabled flag", () => {
  it("is off unless on, never in classic", () => {
    expect(resolveMealPlans("new", undefined, null)).toBe(false);
    expect(resolveMealPlans("new", false, null)).toBe(false);
    expect(resolveMealPlans("new", true, null)).toBe(true);
    expect(resolveMealPlans("classic", true, true)).toBe(false);
    expect(resolveMealPlans("new", false, true)).toBe(true);
    expect(parseMealPlansParam("?mealplans=1")).toBe(true);
    expect(parseMealPlansParam("?x=1")).toBeNull();
  });
});

describe("plan preferences rows", () => {
  it("shows Not set for questions never answered", () => {
    const rows = preferenceGroups(EMPTY_PLAN_ANSWERS).flatMap((g) => g.rows.map((r) => r.value));
    expect(rows.every((v) => v === "Not set")).toBe(true);
  });
  it("shows answers and opens the right step", () => {
    const g = preferenceGroups({ ...EMPTY_PLAN_ANSWERS, meal_goal: "build-muscle", allergies: ["Peanuts"], restrictions: ["Halal"], dislikes: [] });
    expect(g[0]!.rows[0]).toMatchObject({ value: "Build muscle", target: { quiz: "meal", step: 1 } });
    expect(g[2]!.rows[1]!.value).toBe("Peanuts, Halal");
    expect(g[2]!.rows[2]!.value).toBe("None");
  });
});

describe("meal quiz empty results state", () => {
  const component = readFileSync(new URL("../../../src/components/redesign/NewFindMealPlan.tsx", import.meta.url), "utf8");
  const start = component.indexOf("if (!match) {");
  const end = component.indexOf("const { best, also, dropped } = match;");
  if (start < 0 || end < start) throw new Error("Missing meal quiz empty state block");
  const emptyState = component.slice(start, end);

  it("shows the title, the helper line and the Change answers button", () => {
    expect(emptyState).toContain("No plan fits all your answers yet");
    expect(emptyState).toContain("Try changing how you eat across the day.");
    expect(emptyState).toContain("Change answers");
    expect(emptyState.indexOf("No plan fits all your answers yet")).toBeLessThan(emptyState.indexOf("Try changing how you eat across the day."));
    expect(emptyState.indexOf("Try changing how you eat across the day.")).toBeLessThan(emptyState.indexOf("Change answers"));
  });

  it("uses the quiz secondary text style for the helper line", () => {
    const helper = emptyState.slice(emptyState.indexOf("Try changing how you eat across the day.") - 200, emptyState.indexOf("Try changing how you eat across the day."));
    expect(helper).toContain("text-[14px] leading-snug");
    expect(helper).toContain("color: GRAY");
  });
});
