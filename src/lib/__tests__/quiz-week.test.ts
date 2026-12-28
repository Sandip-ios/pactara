import { describe, expect, it } from "vitest";
import rawContent from "./fixtures/exercise-content.json";
import rawLibrary from "./fixtures/match-library.json";
import rawPlans from "./fixtures/workout-plans.json";
import { MEAL_PLAN_CATALOG, getMealPlanContent } from "../meal-plans/content.server";
import { hasCoconut, recipeLabels } from "../explore/recipe-allergens";
import { MEAL_PAIRINGS, getMealPairings } from "../quiz/meal-pairings.server";
import { analyzeQuizLabels } from "../quiz/quiz-labels";
import type { MealPlan } from "../meal-quiz";
import { AVOID_CHIPS, AVOID_TILES } from "../plan-setup-flow";
import { builtDose, plainDose, roundsIn } from "../quiz/quiz-dose";
import { quizInputSchema, waitlistSchema } from "../quiz/quiz-schemas";
import type { QuizInput, QuizWorkouts } from "../quiz/quiz-types";
import { firstWeekDays, pickQuizMeals, pickQuizWorkouts, planDaysNote, type QuizLibraryExercise, type QuizPlanRow } from "../quiz/quiz-week";
import type { EquipmentKey, PlanGoal } from "../workout-plans";

/** The 18 plans the migrations ship (first week), the public library, and what each exercise has to show: number of steps and its drawing. */
const plans = rawPlans as unknown as QuizPlanRow[];
const content = rawContent as unknown as Record<string, [number, string]>;
const library: QuizLibraryExercise[] = (rawLibrary as Omit<QuizLibraryExercise, "custom" | "imageStart" | "imagePeak" | "imageBg" | "hasSteps">[])
  .map((e) => ({ ...e, custom: false, imageStart: content[e.id]?.[1] ?? null, imagePeak: null, imageBg: null, hasSteps: (content[e.id]?.[0] ?? 0) > 0 }));
const byId = new Map(library.map((e) => [e.id, e]));
const steps = async (ids: string[]) => new Map(ids.map((id) => [id, Array.from({ length: content[id]?.[0] ?? 0 }, (_, i) => `Step ${i + 1}`)]));

const GOALS: PlanGoal[] = ["muscle", "fat_loss", "glutes", "strength", "beginner", "mobility", "run"];
const LEVELS = ["new", "some", "regular"] as const;
const OWN: EquipmentKey[] = ["gym", "dumbbells", "kettlebell", "band"];
/** Just my body, and every mix of the other four. */
const GEAR: EquipmentKey[][] = [["none"], ...Array.from({ length: 15 }, (_, i) => OWN.filter((_e, k) => ((i + 1) >> k) & 1))];
const DAYS: Record<number, number[]> = { 1: [2], 2: [1, 4], 3: [0, 2, 4], 4: [0, 1, 3, 5], 5: [0, 1, 2, 4, 5], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
const ask = (x: Partial<QuizInput>): QuizInput => ({ want: "work", goal: "muscle", seed: "seed-0001", today: "2026-12-28", experience: "new", equipment: ["none"], days: [0, 2, 4], ...x });
const pick = (x: Partial<QuizInput>) => pickQuizWorkouts(ask(x), plans, library, steps);

/* Written out here on purpose: the test must not follow the rules in the code. */
const OWNS: Record<string, string[]> = {
  none: ["bodyweight"], dumbbells: ["bodyweight", "dumbbell"], kettlebell: ["bodyweight", "kettlebell"], band: ["bodyweight", "band"],
  gym: ["bodyweight", "dumbbell", "kettlebell", "band", "barbell", "cable", "machine", "other"],
};
const GYM_BENCHES = ["hyperextension-hold-bench", "back-extension", "captains-chair-knee-raise", "captains-chair-leg-raise", "decline-crunch", "dragon-flag", "band-assisted-pull-ups"];
const HARDEST_PLAN: Record<string, string[]> = {
  new: ["Total beginner", "Beginner", "All levels"],
  some: ["Total beginner", "Beginner", "All levels", "Beginner–intermediate"],
  regular: ["Total beginner", "Beginner", "All levels", "Beginner–intermediate", "Intermediate"],
};
const HARDEST_MOVE: Record<string, (string | null)[]> = { new: ["beginner", null], some: ["beginner", "intermediate", null], regular: ["beginner", "intermediate", null] };
const exercisesOf = (w: QuizWorkouts) => w.days.flatMap((d) => d.groups.flatMap((g) => g.items));

describe("the quiz's workouts, for every goal, level, equipment and number of days", () => {
  it("always finds a week they can do, with a drawing and instructions for every exercise, the same each time", async () => {
    const bad = new Set<string>();
    let kinds = { plan: 0, split: 0 };
    for (const goal of GOALS) for (const experience of LEVELS) for (const equipment of GEAR) for (let n = 1; n <= 7; n++) {
      const tag = `${goal}|${experience}|${equipment}|${n}`;
      const x = { goal, experience, equipment, days: DAYS[n]! };
      const w = await pick(x);
      if (!w) { bad.add(`${tag} nothing`); continue; }
      kinds = { ...kinds, [w.save.kind]: kinds[w.save.kind] + 1 };
      const allowed = new Set(equipment.flatMap((k) => OWNS[k]!));
      for (const e of exercisesOf(w)) {
        const lib = byId.get(e.id);
        if (!lib || !allowed.has(lib.equipment) || (!equipment.includes("gym") && GYM_BENCHES.includes(e.id))) bad.add(`${tag} needs ${lib?.equipment}: ${e.id}`);
        if (w.save.kind === "split" && lib && !HARDEST_MOVE[experience]!.includes(lib.difficulty)) bad.add(`${tag} too hard: ${e.id}`);
        if (!e.image) bad.add(`${tag} no drawing: ${e.id}`);
        if (!e.plain && !e.steps.length) bad.add(`${tag} no instructions: ${e.id}`);
        if (!e.dose) bad.add(`${tag} no sets: ${e.id}`);
      }
      if (w.days.some((d) => d.count < 1)) bad.add(`${tag} empty day`);
      const { save } = w;
      if (save.kind === "plan") {
        const p = plans.find((q) => q.slug === save.planSlug)!;
        if (p.goal !== goal) bad.add(`${tag} other goal: ${p.slug}`);
        if (!HARDEST_PLAN[experience]!.includes(p.level)) bad.add(`${tag} plan too hard: ${p.slug}`);
        if (["muscle", "fat_loss", "glutes", "strength"].includes(goal) && w.days.length > n) bad.add(`${tag} more days than picked: ${p.slug}`);
      } else if (w.days.length !== n) bad.add(`${tag} built ${w.days.length} days`);
      if (n === 3 && JSON.stringify(await pick(x)) !== JSON.stringify(w)) bad.add(`${tag} changed`);
    }
    expect([...bad]).toEqual([]);
    expect(kinds.plan).toBeGreaterThan(0);
    expect(kinds.split).toBeGreaterThan(0);
  }, 300_000);

  it("another seed gives another built week, and what is kept says exactly which", async () => {
    const x = { goal: "muscle" as const, experience: "new" as const, equipment: ["none" as const], days: [0, 2, 4], today: "2026-12-30" };
    const a = await pick(x);
    const b = await pick({ ...x, seed: "seed-0002" });
    expect(a!.save.kind).toBe("split");
    expect(a!.save).not.toEqual(b!.save);
    if (a!.save.kind !== "split") return;
    // 30 December 2026 is a Wednesday, so Wednesday comes first.
    expect(a!.save.trainingDays).toEqual([2, 4, 0]);
    expect(a!.save.days.map((d) => d.date)).toEqual(["2026-12-30", "2027-01-01", "2027-01-04"]);
    expect(a!.save).toMatchObject({ seed: "seed-0001", startDate: "2026-12-30", split: "full", setup: { minutes: 60, level: "beginner", equipment: ["bodyweight"] } });
    const shown = a!.days[0]!.groups;
    expect(shown[0]!.items.map((e) => e.id)).toEqual(a!.save.days[0]!.warmupIds);
    expect(shown[1]!.items.map((e) => e.id)).toEqual(a!.save.days[0]!.exerciseIds);
    expect(a!.meta).toBe("3 days a week · 60 min");
  });

  it("uses a ready-made plan only when it fits, and says so when the days differ", async () => {
    const band = await pick({ goal: "glutes", experience: "some", equipment: ["band"], days: [0, 2, 4] });
    expect(band).toMatchObject({ title: "Glutes at Home", photo: "band", note: null, save: { kind: "plan", planSlug: "glutes-at-home" } });
    expect((await pick({ goal: "glutes", equipment: ["band"], days: DAYS[5]! }))!.note).toBe("You picked 5 days. This plan has 3 workouts, so use the others for rest or a walk.");
    // Two days is fewer than the plan needs: built instead.
    expect((await pick({ goal: "glutes", equipment: ["band"], days: [0, 3] }))!.save.kind).toBe("split");
    expect((await pick({ goal: "run", experience: "new", days: [0, 3] }))!.note).toBe("This plan has 5 workouts. Do them in order on the days you train.");
    expect(planDaysNote(3, 3)).toBeNull();
    // Dumbbells alone don't cover a plan with band moves in it.
    expect((await pick({ goal: "glutes", experience: "some", equipment: ["dumbbells"], days: DAYS[4]! }))!.save.kind).toBe("split");
  });

  it("a plan whose days change from week to week keeps every day of week 1", () => {
    const run = plans.find((p) => p.slug === "first-5k")!;
    expect(firstWeekDays(run.days).map((d) => d.dayNumber)).toEqual([1, 2, 3, 4, 5]);
  });

  it("says sets and reps in plain words", () => {
    expect(plainDose("3x10 each side")).toBe("3 sets of 10 each side");
    expect(plainDose("2x30 sec")).toBe("2 sets of 30 seconds");
    expect(plainDose("3x8-12")).toBe("3 sets of 8 to 12");
    expect(plainDose("1x5")).toBe("1 set of 5");
    expect(plainDose("3x12 steps each way")).toBe("3 sets of 12 steps each way");
    expect(plainDose("1 min each side")).toBe("1 minute each side");
    expect(plainDose("30 sec on / 30 sec off", roundsIn("4 rounds, 30 sec on / 30 sec off"))).toBe("4 rounds: 30 seconds on, 30 seconds off");
    expect(plainDose("8 rounds: run 1 min / walk 90 sec")).toBe("8 rounds: run 1 minute, walk 90 seconds");
    expect(builtDose({ sets: 3, reps: "10" })).toBe("3 sets of 10");
    expect(builtDose({ sets: 1, reps: "", seconds: 30 })).toBe("1 set of 30 seconds");
  });
});

const catalog: MealPlan[] = MEAL_PLAN_CATALOG.map((p) => ({
  slug: p.slug, name: p.name, coverUrl: null, weeks: p.weeks, daysPerWeek: p.days_per_week, goals: p.goals, diets: p.diets, primaryDiet: p.primary_diet,
  freeFrom: p.free_from, freeFromWithSwaps: p.free_from_with_swaps, ingredients: p.ingredients, rhythms: p.rhythms, tags: p.tags, sortOrder: p.sort_order,
}));
const DIETS = ["classic", "flexitarian", "low-carb", "paleo", "pescatarian", "vegetarian", "vegan"];
const AVOID = [...AVOID_TILES.map((t) => t.value), ...AVOID_CHIPS];
/** None, and every one, two and three of them. */
const MIXES: string[][] = [[], ...AVOID.flatMap((a, i) => [[a], ...AVOID.slice(i + 1).flatMap((b, j) => [[a, b], ...AVOID.slice(i + j + 2).map((c) => [a, b, c])])])];
const meals = (x: Partial<QuizInput>) => pickQuizMeals(ask({ want: "meals", diet: "classic", avoid: [], dislikes: [], rhythm: "3-meals", ...x }), catalog, getMealPlanContent, getMealPairings);

describe("the quiz's meals", () => {
  it("covers everything they avoid as written, or shows no plan: every diet with none to three picks", () => {
    expect(MIXES).toHaveLength(1 + 14 + 91 + 364);
    const bad = new Set<string>();
    for (const diet of DIETS) for (const avoid of MIXES) for (const goal of ["muscle", "fat_loss", "beginner", "run"] as const) {
      const m = meals({ diet, avoid, goal });
      const possible = MEAL_PLAN_CATALOG.some((p) => p.diets.includes(diet) && avoid.every((x) => p.free_from.includes(x)));
      if (!m) { if (possible) bad.add(`${diet}|${avoid} has a safe plan`); continue; }
      const plan = getMealPlanContent(m.save.mealPlanSlug)!;
      if (!plan.diets.includes(diet)) bad.add(`${diet} got ${plan.slug}`);
      for (const x of avoid) if (!plan.free_from.includes(x)) bad.add(`${diet}|${avoid} got ${plan.slug}`);
    }
    expect([...bad]).toEqual([]);
  }, 60_000);

  it("shows no plan at all when none is safe, even if swaps could make one work", () => {
    const only = catalog.filter((p) => p.slug === "classic-build");
    const from = (avoid: string[]) => pickQuizMeals(ask({ want: "meals", goal: "muscle", diet: "classic", avoid, dislikes: [], rhythm: "3-meals" }), only, getMealPlanContent, getMealPairings);
    expect(from(["Fish"])!.save.mealPlanSlug).toBe("classic-build");
    expect(from(["Dairy"])).toBeNull();
    expect(from(["Fish", "Eggs"])).toBeNull();
  });

  it("never uses a plan that only works with swaps", () => {
    // Classic Build is only fish-free without swaps; dairy needs one.
    expect(getMealPlanContent("classic-build")!.free_from_with_swaps).toContain("Dairy");
    expect(meals({ goal: "muscle", avoid: ["Fish"] })!.title).toBe("Classic Build");
    expect(meals({ goal: "muscle", avoid: ["Dairy"] })!.title).not.toBe("Classic Build");
    expect(meals({ diet: "paleo", avoid: ["Eggs", "Fish", "Soy"] })?.title).not.toBe("Paleo Reset");
  });

  it("'3 and snacks' shows week 1 with the slots that are really there, and no nutrition numbers", () => {
    for (const p of MEAL_PLAN_CATALOG.filter((q) => q.primary_diet !== "keto")) {
      const m = pickQuizMeals(ask({ want: "meals", diet: p.primary_diet, avoid: [], dislikes: [], rhythm: "3-meals-snacks" }), catalog.filter((c) => c.slug === p.slug), getMealPlanContent, getMealPairings)!;
      expect(m.days).toHaveLength(7);
      expect(m.days[0]!.meals.map((x) => x.name)).toEqual(p.entries.filter((e) => e.week === 1 && e.day === 1).sort((a, b) => ["breakfast", "lunch", "dinner", "snack1", "snack2"].indexOf(a.slot) - ["breakfast", "lunch", "dinner", "snack1", "snack2"].indexOf(b.slot)).map((e) => e.label));
      expect(m.meta).toBe("4 weeks · 3 meals and 2 snacks a day");
      for (const d of m.days) {
        expect(d.sittings).toBeUndefined();
        const snacks = d.meals.filter((x) => x.slot === "Snack").length;
        expect(d.line).toBe(`${d.meals.length - snacks} meals, ${snacks} snacks`);
        for (const x of d.meals) expect(x.photo ? x.ingredients.length > 0 && x.steps.length > 0 : !!x.emoji, x.name).toBe(true);
      }
      const sent = JSON.stringify(m);
      expect(sent).not.toMatch(/"(kcal|protein_g|carbs_g|fat_g|net_carbs_g|protein|carbs|fat|calories)":/);
      expect(sent).not.toMatch(/\bcalories\b|\bkcal\b|\d+ ?g (of )?(protein|carbs?|fat)\b/i);
    }
  });

  it("marks coconut only for someone who avoids tree nuts", () => {
    const of = (avoid: string[]) => meals({ diet: "vegan", goal: "beginner", avoid })!.days.flatMap((d) => d.meals);
    const marked = of(["Tree nuts"]);
    expect(marked.some((m) => m.coconut)).toBe(true);
    for (const m of marked) expect(m.coconut, m.name).toBe(m.ingredients.some((i) => /coconut/i.test(i) && !/coconut-free/i.test(i)));
    expect(of(["Peanuts"]).some((m) => m.coconut)).toBe(false);
  });

  it("gives every strict flag a label line, without duplicates, amounts or real-ingredient cover-ups", () => {
    const bad = new Set<string>();
    const conflicts = new Set<string>();
    for (const plan of MEAL_PLAN_CATALOG) {
      const content = getMealPlanContent(plan.slug)!;
      const recipes = new Map(content.recipes.map((r) => [r.slug, r]));
      // Week 1 as written, plus every breakfast that is swapped in for two meals, in all four weeks.
      const swapped = Object.values(MEAL_PAIRINGS[plan.slug]!).flatMap((d) => d["2-meals"].breakfastRecipe ?? []);
      const slugs = new Set([...content.entries.filter((e) => e.week === 1).flatMap((e) => e.recipe_slug ?? []), ...swapped]);
      for (const pick of plan.free_from) for (const slug of slugs) {
        const recipe = recipes.get(slug)!;
        const analysis = analyzeQuizLabels(recipe, [pick]);
        for (const conflict of analysis.conflicts) conflicts.add(`${plan.slug}|${pick}|${recipe.slug}|${conflict}`);
        const own = recipe.notes.filter((n) => /^label check/i.test(n.label ?? "")).map((n) => n.text);
        const lines = [...own, ...analysis.lines];
        const coconut = pick === "Tree nuts" && [...recipe.ingredients, ...recipe.steps, ...recipe.notes.map((n) => n.text)].some(hasCoconut);
        if (recipeLabels([recipe]).contains.includes(pick) && !lines.length && !coconut) bad.add(`${plan.slug}|${pick}|${recipe.slug} has no line`);
        if (new Set(lines).size !== lines.length) bad.add(`${plan.slug}|${pick}|${recipe.slug} repeats a line`);
        for (const line of lines) {
          if (!line.trim()) bad.add(`${plan.slug}|${pick}|${recipe.slug} has an empty line`);
          if (/[\d½¼¾⅓⅔⅛⅜⅝⅞]/.test(line)) bad.add(`${plan.slug}|${pick}|${recipe.slug} has an amount: ${line}`);
        }
      }
    }
    expect([...conflicts]).toEqual([]);
    expect([...bad]).toEqual([]);
  });

  it("uses the requested food wording and keeps an existing note from being repeated", () => {
    const recipe = (planSlug: string, recipeSlug: string) => getMealPlanContent(planSlug)!.recipes.find((r) => r.slug === recipeSlug)!;
    expect(analyzeQuizLabels(recipe("classic-everyday", "shakshuka-with-gluten-free-toast"), ["Dairy"]).lines).toEqual(["pick a bread that's dairy-free."]);
    expect(analyzeQuizLabels(recipe("classic-lean", "turkey-sausage-and-sweet-potato-hash"), ["Gluten"]).lines).toEqual(["pick a turkey sausage that's gluten-free."]);
    expect(analyzeQuizLabels(recipe("paleo-reset", "turkey-sausage-and-sweet-potato-hash"), ["No pork"]).lines).toEqual([]);
    expect(analyzeQuizLabels(recipe("classic-lean", "coconut-yogurt-with-berries"), ["Tree nuts"]).lines).toEqual([]);
  });

  it("says oats, not flour, when the ingredient is oats blended into flour", () => {
    let found = 0;
    for (const plan of MEAL_PLAN_CATALOG.filter((p) => p.free_from.includes("Gluten"))) for (const r of plan.recipes) {
      if (!r.ingredients.some((i) => /oats, blended into flour/.test(i))) continue;
      found++;
      const { lines } = analyzeQuizLabels(r, ["Gluten"]);
      expect(lines, `${plan.slug} ${r.slug}`).toContain("pick oats that are gluten-free.");
      expect(lines.join(" "), `${plan.slug} ${r.slug}`).not.toContain("flour");
    }
    expect(found).toBe(9);
  });

  it("adds nothing when the visitor picked no allergy or restriction", () => {
    const m = meals({ avoid: [] })!;
    expect(m.days.flatMap((d) => d.meals).every((x) => x.labelChecks.length === 0)).toBe(true);
  });
});

describe("meals a day", () => {
  const SLOTS = ["breakfast", "dinner", "lunch", "snack1", "snack2"];
  const of = (slug: string, rhythm: string, avoid: string[] = []) => {
    const p = getMealPlanContent(slug)!;
    return pickQuizMeals(ask({ want: "meals", diet: p.primary_diet, avoid, dislikes: [], rhythm }), catalog.filter((c) => c.slug === slug), getMealPlanContent, getMealPairings)!;
  };

  it("the approved pairings use every entry of all 28 days once, with one main first and at most three items", () => {
    expect(Object.keys(MEAL_PAIRINGS).sort()).toEqual(MEAL_PLAN_CATALOG.map((p) => p.slug).sort());
    const bad = new Set<string>();
    for (const p of MEAL_PLAN_CATALOG) {
      const days = MEAL_PAIRINGS[p.slug]!;
      if (Object.keys(days).length !== 28) bad.add(`${p.slug} has ${Object.keys(days).length} days`);
      for (let w = 1; w <= 4; w++) for (let d = 1; d <= 7; d++) for (const [rhythm, names] of [["3-meals", ["breakfast", "lunch", "dinner"]], ["2-meals", ["lunch", "dinner"]]] as const) {
        const tag = `${p.slug} ${w}-${d} ${rhythm}`;
        const { breakfastRecipe, ...sittings } = days[`${w}-${d}`]![rhythm];
        if (Object.keys(sittings).join() !== names.join()) bad.add(`${tag} sittings`);
        const lists = Object.values(sittings);
        const used = lists.flatMap((l) => l.map((i) => i.slot)).sort();
        const real = p.entries.filter((e) => e.week === w && e.day === d).map((e) => e.slot).sort();
        if (used.join() !== SLOTS.join() || real.join() !== SLOTS.join()) bad.add(`${tag} entries`);
        for (const l of lists) {
          if (l.length > 3) bad.add(`${tag} too many`);
          if (l[0]?.role !== "Main" || l.filter((i) => i.role === "Main").length !== 1) bad.add(`${tag} main`);
          if (l.some((i) => !["Main", "On the side", "Drink", "After"].includes(i.role))) bad.add(`${tag} role`);
        }
        if (breakfastRecipe && (rhythm !== "2-meals" || !p.recipes.some((r) => r.slug === breakfastRecipe))) bad.add(`${tag} ${breakfastRecipe}`);
      }
    }
    expect([...bad]).toEqual([]);
  });

  it("shows each day of week 1 as the pairings say, and nothing else", () => {
    for (const p of MEAL_PLAN_CATALOG.filter((q) => q.primary_diet !== "keto")) for (const rhythm of ["3-meals", "2-meals"] as const) {
      const m = of(p.slug, rhythm);
      const n = rhythm === "3-meals" ? "3 meals" : "2 meals";
      expect(m.meta).toBe(`4 weeks · ${n} a day`);
      expect(m.save).toEqual({ mealPlanSlug: p.slug, rhythm });
      expect(m.days).toHaveLength(7);
      const entry = (day: number, slot: string) => p.entries.find((e) => e.week === 1 && e.day === day && e.slot === slot)!;
      // The big photo stays Day 1's lunch.
      expect(m.photo).toBe(entry(1, "lunch").recipe_slug);
      m.days.forEach((d, i) => {
        const pairing = MEAL_PAIRINGS[p.slug]![`1-${i + 1}`]![rhythm];
        expect(d.line).toBe(n);
        expect(d.sittings!.map((s) => s.name)).toEqual(rhythm === "3-meals" ? ["Breakfast", "Lunch", "Dinner"] : ["Lunch", "Dinner"]);
        for (const s of d.sittings!) {
          const want = pairing[s.name.toLowerCase() as "lunch"]!;
          const shown = s.items.map((k) => d.meals[k]!);
          expect(shown.map((x) => x.slot)).toEqual(want.map((x) => x.role));
          expect(shown.map((x) => x.name)).toEqual(want.map((x) => {
            const swap = x.slot === "breakfast" ? p.recipes.find((r) => r.slug === pairing.breakfastRecipe) : undefined;
            return swap?.name ?? entry(i + 1, x.slot).label;
          }));
          const fruit = want.some((x) => !entry(i + 1, x.slot).recipe_slug);
          expect(s.count).toBe(want.length === 1 ? "1 recipe" : `${want.length} ${fruit ? "items" : "recipes"}`);
          expect(shown[0]!.photo).toBeTruthy();
        }
      });
    }
  });

  it("a breakfast swapped in for two meals is that recipe in full, and only there", () => {
    const recipe = getMealPlanContent("classic-lean")!.recipes.find((r) => r.slug === "apple-cinnamon-protein-oats")!;
    expect(MEAL_PAIRINGS["classic-lean"]!["1-2"]!["2-meals"].breakfastRecipe).toBe(recipe.slug);
    const day = of("classic-lean", "2-meals", ["Gluten"]).days[1]!;
    const shown = day.meals.find((m) => m.name === recipe.name)!;
    expect(shown).toMatchObject({ slot: "After", photo: recipe.slug, time: recipe.time, ingredients: recipe.ingredients, steps: recipe.steps, leftovers: false });
    expect(shown.labelChecks).toEqual([...recipe.notes.filter((n) => /^label check/i.test(n.label ?? "")).map((n) => n.text), ...analyzeQuizLabels(recipe, ["Gluten"]).lines]);
    expect(of("classic-lean", "3-meals").days[1]!.meals.some((m) => m.name === recipe.name)).toBe(false);
  });

  it("sends no nutrition numbers and no other week", () => {
    const sent = JSON.stringify(of("classic-build", "2-meals"));
    expect(sent).not.toMatch(/"(kcal|protein_g|carbs_g|fat_g|net_carbs_g)":|"[2-4]-[1-7]"/);
  });
});

describe("what the server accepts", () => {
  const good = { want: "both", goal: "glutes", seed: "abcdef12", today: "2026-12-28", experience: "some", equipment: ["band"], days: [0, 2, 4], diet: "classic", avoid: ["Fish"], dislikes: ["Olives"], rhythm: "3-meals-snacks" };
  it("takes the quiz's own answers and nothing else", () => {
    expect(quizInputSchema.safeParse(good).success).toBe(true);
    for (const wrong of [{ diet: "keto" }, { rhythm: "16-8" }, { days: [] }, { days: [0, 0] }, { today: "2026-02-31" }, { avoid: ["None of these"] }, { name: "Maya" }, { equipment: undefined }]) {
      expect(quizInputSchema.safeParse({ ...good, ...wrong }).success, JSON.stringify(wrong)).toBe(false);
    }
  });
  it("keeps an email lowercase and refuses a broken one", () => {
    expect(waitlistSchema.parse({ email: "  Maya@Example.com " }).email).toBe("maya@example.com");
    for (const email of ["maya", "maya@", "a b@example.com", `${"a".repeat(260)}@example.com`]) expect(waitlistSchema.safeParse({ email }).success, email).toBe(false);
  });
});
