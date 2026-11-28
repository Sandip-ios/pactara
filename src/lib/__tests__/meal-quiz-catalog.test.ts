import { describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import catalog from "../meal-plans/catalog.json";
import { loadMealPlans } from "../plan-answers.server";
import { ALLERGIES, RESTRICTIONS, MEAL_DIETS, matchMealPlans, type MealAnswers, type MealPlan } from "../meal-quiz";

// Use the shipped 15 rows, not hand-written approximations of their coverage.
const plans: MealPlan[] = catalog.map((r) => ({
  slug: r.slug, name: r.name, coverUrl: null, weeks: r.weeks, daysPerWeek: r.days_per_week,
  goals: r.goals, diets: r.diets, primaryDiet: r.primary_diet, freeFrom: r.free_from,
  freeFromWithSwaps: r.free_from_with_swaps.length ? r.free_from_with_swaps : r.free_from,
  ingredients: r.ingredients, rhythms: r.rhythms, tags: r.tags, sortOrder: r.sort_order,
}));
const answers = (diet: string, patch: Partial<MealAnswers> = {}): MealAnswers => ({
  diet, allergies: [], restrictions: [], dislikes: [], ...patch,
});

describe("real meal catalog matching", () => {
  it("uses all 15 catalog plans", () => expect(plans).toHaveLength(15));
  it.each([
    ["vegan", { allergies: ["Soy"] }, "plant-balance"],
    ["classic", { goal: "lose-fat", allergies: ["Fish"] }, "classic-lean"],
    ["classic", { goal: "build-muscle", dislikes: ["Salmon"] }, "classic-build"],
    ["vegetarian", { goal: "eat-healthier", allergies: ["Eggs"] }, "veggie-balance"],
    ["keto", { allergies: ["Dairy"] }, "keto-lean"],
    ["keto", { restrictions: ["Kosher"] }, "keto-lean"],
    ["paleo", { goal: "lose-fat" }, "paleo-reset"],
    ["pescatarian", { allergies: ["Fish"] }, "pescatarian-balance"],
  ] satisfies [string, Partial<MealAnswers>, string][])("%s %j selects %s", (diet, patch, slug) => {
    const result = matchMealPlans(plans, answers(diet, patch));
    expect(result?.best.plan.slug).toBe(slug);
    expect(result?.also.every((r) => r.plan.primaryDiet === diet)).toBe(true);
  });

  const singles = MEAL_DIETS.flatMap(({ value: diet }) => [...ALLERGIES, ...RESTRICTIONS].map((avoid) => ({ diet, avoid })));
  it.each(singles)("single coverage: $diet + $avoid", ({ diet, avoid }) => {
    const result = matchMealPlans(plans, answers(diet, {
      allergies: ALLERGIES.includes(avoid) ? [avoid] : [],
      restrictions: RESTRICTIONS.includes(avoid) ? [avoid] : [],
    }));
    expect(result?.best.plan.diets).toContain(diet);
    expect(result?.best.plan.freeFromWithSwaps).toContain(avoid);
  });

  const pairAvoid = ["Dairy", "Eggs", "Fish", "Shellfish", "Soy", "Kosher"];
  const pairs = ["classic", "flexitarian", "pescatarian", "vegetarian", "vegan", "low-carb", "paleo"].flatMap((diet) =>
    pairAvoid.flatMap((first, i) => pairAvoid.slice(i + 1).map((second) => ({ diet, first, second }))),
  );
  it.each(pairs)("pair coverage: $diet + $first + $second", ({ diet, first, second }) => {
    const avoid = [first, second];
    const result = matchMealPlans(plans, answers(diet, {
      allergies: avoid.filter((x) => ALLERGIES.includes(x)),
      restrictions: avoid.filter((x) => RESTRICTIONS.includes(x)),
    }));
    expect(result?.best.plan.diets).toContain(diet);
    for (const x of avoid) expect(result?.best.plan.freeFromWithSwaps).toContain(x);
  });
  it("covers exactly 112 single cases and 105 pairs", () => {
    expect(singles).toHaveLength(112);
    expect(pairs).toHaveLength(105);
  });
});

describe("matching stage and ranking precedence", () => {
  const base = plans.find((p) => p.slug === "classic-lean");
  if (!base) throw new Error("Missing Classic Lean");
  const plan = (slug: string, patch: Partial<MealPlan> = {}): MealPlan => ({ ...base, slug, ...patch });

  it("tries all own-diet stages before other-diet exact matches; also stays in the same pool", () => {
    const result = matchMealPlans([
      plan("other", { primaryDiet: "vegan", goals: ["build-muscle"], rhythms: ["2-meals"] }),
      plan("own-a"), plan("own-b", { sortOrder: 99 }),
    ], answers("classic", { goal: "build-muscle", rhythm: "2-meals" }));
    expect(result?.best.plan.slug).toBe("own-a");
    expect(result?.dropped).toEqual(["rhythm", "goal"]);
    expect(result?.also.map((r) => r.plan.slug)).toEqual(["own-b"]);
  });
  it("falls back to compatible diets only when no own-diet plan passes hard filters", () => {
    const result = matchMealPlans([
      plan("own", { freeFromWithSwaps: [] }),
      plan("other", { primaryDiet: "vegan", goals: ["build-muscle"], rhythms: ["2-meals"] }),
      plan("other-two", { primaryDiet: null, goals: ["build-muscle"], rhythms: ["2-meals"], sortOrder: 99 }),
    ], answers("classic", { allergies: ["Fish"], goal: "build-muscle", rhythm: "2-meals" }));
    expect(result?.best.plan.slug).toBe("other");
    expect(result?.also.map((r) => r.plan.slug)).toEqual(["other-two"]);
    expect(result?.dropped).toEqual([]);
  });
  it("ranks fewer needed swaps before dislikes, then sort order and slug", () => {
    const all = ["Dairy", "Fish"];
    const candidates = [
      plan("two-swaps", { freeFrom: [], freeFromWithSwaps: all, sortOrder: -10 }),
      plan("one-swap", { freeFrom: ["Dairy"], freeFromWithSwaps: all, sortOrder: -5 }),
      plan("plain-disliked", { freeFrom: all, freeFromWithSwaps: all, ingredients: ["Salmon"], sortOrder: -20 }),
      plan("z", { freeFrom: all, freeFromWithSwaps: all, ingredients: [], sortOrder: 0 }),
      plan("a", { freeFrom: all, freeFromWithSwaps: all, ingredients: [], sortOrder: 0 }),
      plan("later", { freeFrom: all, freeFromWithSwaps: all, ingredients: [], sortOrder: 1 }),
    ];
    const a = answers("classic", { allergies: all, dislikes: ["Salmon"] });
    expect(matchMealPlans(candidates, a)?.best.plan.slug).toBe("a");
    expect(matchMealPlans(candidates, a)?.also.map((r) => r.plan.slug)).toEqual(["z", "later"]);
    expect(matchMealPlans(candidates.slice(0, 3), a)?.best.plan.slug).toBe("plain-disliked");
    expect(matchMealPlans(candidates.slice(0, 2), a)?.best.plan.slug).toBe("one-swap");
  });
});

describe("meal plan loader", () => {
  it("loads primary diet and swap coverage from rows, falling back only for empty coverage", async () => {
    const rows = catalog.map((r) => ({ ...r, cover_url: null }));
    const order = vi.fn().mockResolvedValue({ data: rows, error: null });
    const eq = vi.fn().mockReturnValue({ order });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    const context = { supabase: { from } as unknown as SupabaseClient, userId: "test" };
    const loaded = await loadMealPlans(context);
    expect(loaded).toEqual(plans);
    expect(eq).toHaveBeenCalledWith("published", true);
    const first = rows[0];
    if (!first) throw new Error("Missing catalog row");
    order.mockResolvedValue({ data: [{ ...first, primary_diet: null, free_from_with_swaps: [] }], error: null });
    const fallback = await loadMealPlans(context);
    expect(fallback[0]?.primaryDiet).toBeNull();
    expect(fallback[0]?.freeFromWithSwaps).toEqual(first.free_from);
  });
});