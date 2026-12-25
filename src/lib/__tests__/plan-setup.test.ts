import { describe, expect, it } from "vitest";
import { MEAL_PLAN_CATALOG } from "../meal-plans/content.server";
import type { MealPlan } from "../meal-quiz";
import { quizDaysFrom, type QuizPlan } from "../plan-quiz";
import { preferenceGroups } from "../plan-preferences";
import { workoutProgress } from "../get-started";
import { EMPTY_PLAN_ANSWERS } from "../meal-quiz";
import { isSplitGoal, setupEquipment, setupMatchSetup, setupMealAnswers, setupMealGoal, setupMealMatch, setupReadyPlan, setupTeenViolation, wantsMeals, wantsWorkouts } from "../plan-setup";

const catalog: MealPlan[] = MEAL_PLAN_CATALOG.map((p) => ({
  slug: p.slug, name: p.name, coverUrl: null, weeks: p.weeks, daysPerWeek: p.days_per_week, goals: p.goals, diets: p.diets, primaryDiet: p.primary_diet,
  freeFrom: p.free_from, freeFromWithSwaps: p.free_from_with_swaps, ingredients: p.ingredients, rhythms: p.rhythms, tags: p.tags, sortOrder: p.sort_order,
}));

describe("plan setup rules", () => {
  it("knows what each choice asks for", () => {
    expect([wantsWorkouts("work"), wantsMeals("work")]).toEqual([true, false]);
    expect([wantsWorkouts("meals"), wantsMeals("meals")]).toEqual([false, true]);
    expect([wantsWorkouts("both"), wantsMeals("both")]).toEqual([true, true]);
    expect((["muscle", "fat_loss", "glutes", "strength", "beginner", "run", "mobility"] as const).filter(isSplitGoal)).toEqual(["muscle", "fat_loss", "glutes", "strength"]);
  });
  it("turns the answers into a Workout Match setup", () => {
    expect(setupMatchSetup("muscle", "new", ["dumbbells", "band"], null)).toEqual({ equipment: ["dumbbells", "bands"], level: "beginner", goal: "muscle", minutes: 60 });
    expect(setupMatchSetup("glutes", "some", ["gym"], null)).toMatchObject({ level: "intermediate", goal: "muscle" });
    expect(setupMatchSetup("strength", "regular", ["kettlebell"], 30)).toEqual({ equipment: ["kettlebells"], level: "intermediate", goal: "strength", minutes: 30 });
    expect(setupMatchSetup("fat_loss", "new", ["none"], 45)).toEqual({ equipment: ["bodyweight"], level: "beginner", goal: "fat", minutes: 45 });
    expect(setupEquipment(["shoes"])).toEqual(["bodyweight"]);
  });
  it("derives the meal goal from the workout goal, with the under-18 limits", () => {
    expect((["muscle", "glutes", "strength", "fat_loss", "beginner", "mobility", "run"] as const).map((g) => setupMealGoal(g, false)))
      .toEqual(["build-muscle", "build-muscle", "build-muscle", "lose-fat", "eat-healthier", "eat-healthier", "fuel-training"]);
    for (const g of ["muscle", "glutes", "strength", "fat_loss", "beginner", "mobility", "run"] as const) expect(["fuel-training", "eat-healthier"]).toContain(setupMealGoal(g, true));
    expect(setupTeenViolation({ diet: "keto" }, true)).toBe("diet");
    expect(setupTeenViolation({ rhythm: "16-8" }, true)).toBe("rhythm");
    expect(setupTeenViolation({ diet: "keto", rhythm: "16-8" }, false)).toBeNull();
    expect(setupTeenViolation({ diet: "vegan", rhythm: "3-meals" }, true)).toBeNull();
  });
  it("picks the ready-made plan from the same goal only, and a runner has shoes", () => {
    const plan = (slug: string, goal: QuizPlan["goal"], equipmentKey: QuizPlan["equipmentKey"], daysPerWeek: number, level = "Beginner"): QuizPlan => ({ slug, goal, level, daysPerWeek, equipmentKey, gearShort: null });
    const plans = [plan("muscle-a", "muscle", "none", 3), plan("run-5k", "run", "shoes", 3), plan("run-10k", "run", "shoes", 4, "Intermediate"), plan("mob", "mobility", "none", 5), plan("move", "beginner", "none", 3)];
    expect(setupReadyPlan(plans, { goal: "run", experience: "new", equipment: ["none"], days: 3 })?.slug).toBe("run-5k");
    expect(setupReadyPlan(plans, { goal: "run", experience: "regular", equipment: ["none"], days: 4 })?.slug).toBe("run-10k");
    expect(setupReadyPlan(plans, { goal: "mobility", experience: "new", equipment: ["none"], days: 1 })?.slug).toBe("mob");
    expect(setupReadyPlan(plans, { goal: "beginner", experience: "new", equipment: ["gym"], days: 7 })?.slug).toBe("move");
    expect(setupReadyPlan(plans.filter((p) => p.goal !== "run"), { goal: "run", experience: "new", equipment: ["none"], days: 3 })).toBeNull();
  });
  it("matches a meal plan and never drops allergies or restrictions", () => {
    const a = setupMealAnswers({ goal: "muscle", diet: "classic", avoid: ["None"], dislikes: ["Olives"], rhythm: "3-meals" }, false);
    expect(a).toEqual({ goal: "build-muscle", diet: "classic", allergies: [], restrictions: [], dislikes: ["Olives"], rhythm: "3-meals" });
    expect(setupMealMatch(catalog, a, false)?.best.plan.slug).toBe("classic-build");
    const avoid = setupMealAnswers({ goal: "fat_loss", diet: "pescatarian", avoid: ["Fish", "Kosher"], dislikes: ["Salmon", "Olives"], rhythm: "3-meals" }, false);
    expect(avoid).toMatchObject({ allergies: ["Fish"], restrictions: ["Kosher"], dislikes: ["Olives"] });
    for (const diet of ["classic", "flexitarian", "low-carb", "keto", "paleo", "pescatarian", "vegetarian", "vegan"]) for (const x of ["Fish", "Soy", "Kosher", "Dairy", "Eggs"]) {
      const m = setupMealMatch(catalog, setupMealAnswers({ goal: "muscle", diet, avoid: [x], dislikes: [], rhythm: "3-meals" }, false), false);
      if (m) expect(m.best.plan.freeFromWithSwaps, `${diet} ${x}`).toContain(x);
    }
    // No plan free of what they avoid: nothing is offered.
    const none = catalog.filter((p) => !p.freeFromWithSwaps.includes("Soy"));
    expect(setupMealMatch(none, setupMealAnswers({ goal: "muscle", diet: "vegan", avoid: ["Soy"], dislikes: [], rhythm: "3-meals" }, false), false)).toBeNull();
    // Under 18 never gets the keto plan.
    expect(setupMealMatch(catalog, { goal: "eat-healthier", diet: "keto", allergies: [], restrictions: [], dislikes: [], rhythm: "3-meals" }, true)).toBeNull();
  });
});

describe("the older quiz keeps 3 to 5 days", () => {
  it("reads 1 to 7 saved days as the nearest of 3 to 5", () => {
    expect([1, 2, 3, 4, 5, 6, 7].map(quizDaysFrom)).toEqual([3, 3, 3, 4, 5, 5, 5]);
    expect(quizDaysFrom(null)).toBeUndefined();
  });
  it("Plan preferences and Get started hand the quiz a value it accepts", () => {
    const row = { ...EMPTY_PLAN_ANSWERS, workout_goal: "muscle", experience: "new", equipment: ["gym"], days: 6 };
    const training = preferenceGroups(row).find((g) => g.label === "TRAINING")!;
    expect(training.rows[2]!.target).toMatchObject({ quiz: "workout", step: 4, search: { days: 5 } });
    expect(workoutProgress({ ...row, days: 1 }).next).toMatchObject({ step: 5, days: 3 });
    expect(workoutProgress({ ...row, days: 4 }).next).toMatchObject({ days: 4 });
  });
});
