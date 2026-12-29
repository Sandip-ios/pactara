import { describe, expect, it } from "vitest";
import { recipeLabels } from "../explore/recipe-allergens";
import { MEAL_PLAN_CATALOG } from "../meal-plans/content.server";
import { quizDayWords } from "../meal-plans/recipe-weekdays";
import type { MealPlanContent, MealRecipe } from "../meal-plans/types";
import { FOODS, type MealPlan } from "../meal-quiz";
import { DISH_KINDS, getDishKinds } from "../quiz/dish-kinds.server";
import { containsLine, dislikedIn, foodsInLine } from "../quiz/food-match";
import { getMealPairings } from "../quiz/meal-pairings.server";
import { swapDisliked, type DishKinds } from "../quiz/meal-swaps";
import type { QuizMeals } from "../quiz/quiz-types";
import { pickQuizMeals } from "../quiz/quiz-week";

const listed = (p: MealPlanContent): MealPlan => ({
  slug: p.slug, name: p.name, coverUrl: null, weeks: p.weeks, daysPerWeek: p.days_per_week, goals: p.goals, diets: p.diets, primaryDiet: p.primary_diet,
  freeFrom: p.free_from, freeFromWithSwaps: p.free_from_with_swaps, ingredients: p.ingredients, rhythms: p.rhythms, tags: p.tags, sortOrder: p.sort_order,
});
const RHYTHMS = ["3-meals-snacks", "3-meals", "2-meals"];
const weekOf = (p: MealPlanContent, rhythm: string, dislikes: string[], avoid: string[] = []): QuizMeals =>
  pickQuizMeals({ want: "meals", goal: "muscle", seed: "seed-0001", today: "2026-12-28", diet: p.primary_diet, avoid, dislikes, rhythm }, [listed(p)], () => p, getMealPairings, getDishKinds)!;
const line = (l: string) => [...foodsInLine(l)];

describe("which foods a dish has", () => {
  it("reads the lines that are easy to get wrong", () => {
    for (const l of ["2 bell peppers, sliced", "½ pepper and ¼ onion, diced", "1 red pepper, diced", "3 peppers, roasted and sliced", "1 jalapeño, chopped", "Carrot, pepper or cucumber sticks, about 100 g per serving"]) expect(line(l), l).toContain("Peppers");
    for (const l of ["Salt and pepper", "1 tsp olive oil, salt, pepper and oregano", "Cucumber, lemon, black pepper and dill", "2 garlic cloves, 1 tsp cumin, salt and pepper"]) expect(line(l), l).not.toContain("Peppers");
    for (const l of ["½ red onion", "2 spring onions", "1 shallot"]) expect(line(l), l).toEqual(["Onions"]);
    for (const l of ["500 g (2 cups) passata or tomato sauce", "60 g (¼ cup) salsa", "1 tbsp tomato paste", "1 can (400 g) chopped tomatoes"]) expect(line(l), l).toEqual(["Tomatoes"]);
    for (const l of ["200 g (½ can) baked beans (gluten-free)", "1 can butter beans", "1 can borlotti or cannellini beans", "2 cans mixed beans", "2 cans kidney, black and pinto beans"]) expect(line(l), l).toEqual(["Beans"]);
    for (const l of ["150 g sirloin steak", "40 g beef jerky", "Steak with rice"]) expect(line(l), l).toEqual(["Beef"]);
    expect(line("2 turkey or chicken sausages (120 g), sliced")).toEqual(["Turkey"]);
    expect(line("100 g (2 links) pork-free turkey sausage")).toEqual(["Turkey"]);
    expect(line("1 tbsp guacamole or mustard-free mayo")).toEqual(["Avocado"]);
    for (const l of ["150 ml light coconut milk", "120 ml coconut cream", "15 g unsweetened coconut chips", "150 g soy-free coconut yogurt"]) expect(line(l), l).toEqual(["Coconut"]);
    for (const l of [
      "1 tbsp olive oil, garlic, onion powder", "1 tbsp avocado oil", "150 g green beans", "1 can chickpeas", "100 g shelled edamame", "500 ml beef broth", "120 ml gluten-free oat milk", "100 ml oat cream",
      "1 tbsp coconut or olive oil, garlic, ginger", "3 tbsp coconut aminos", "1 tsp coconut oil and cinnamon", "200 g plain soy yogurt",
    ]) expect(line(l), l).toEqual([]);
    expect(line("150 g (5 oz) tuna steak")).toEqual(["Tuna"]);
    expect(line("150 g (5 oz) lean lamb leg steak")).toEqual(["Lamb"]);
    expect([...foodsInLine("Beef chili with no beans, topped with avocado", true)].sort()).toEqual(["Avocado", "Beef"]);
    expect([...foodsInLine("Beef and pepper stir-fry", true)].sort()).toEqual(["Beef", "Peppers"]);
  });

  it("matches exactly these lines and names of the whole catalog (read them when this changes)", () => {
    const found = Object.fromEntries(FOODS.map((f) => [f, new Set<string>()]));
    for (const r of MEAL_PLAN_CATALOG.flatMap((p) => p.recipes)) {
      for (const f of foodsInLine(r.name, true)) found[f]!.add(`Name: ${r.name}`);
      for (const l of r.ingredients) for (const f of foodsInLine(l)) found[f]!.add(l);
    }
    expect(Object.fromEntries(FOODS.map((f) => [f, [...found[f]!].sort()]))).toMatchSnapshot();
  });

  it("says it in plain words", () => {
    expect(containsLine([])).toBeNull();
    expect(containsLine(["Onions"])).toBe("Contains onion");
    expect(containsLine(["Peppers"])).toBe("Contains bell pepper");
    expect(containsLine(["Greek yogurt"])).toBe("Contains Greek yogurt");
    expect(containsLine(["Onions", "Tomatoes"])).toBe("Contains onion and tomato");
  });
});

describe("finding a replacement", () => {
  const dish = (slug: string, kcal: number, bad = false, servings = 1): MealRecipe => ({
    slug, name: slug, sort_order: 0, meal: "lunch", servings, servings_note: null, time: "5 min", kcal, per_serving: false, ingredients: [bad ? "1 onion" : "1 carrot"], steps: ["Cook."], notes: [],
  });
  const run = (recipes: MealRecipe[], entries: [number, "breakfast" | "lunch" | "dinner" | "snack1", string, boolean?][], kinds: Partial<DishKinds>, twoMeals = false) =>
    swapDisliked({ recipes }, entries.map(([day, slot, slug, leftovers = false]) => ({ week: 1, day, slot, label: slug, recipe_slug: slug, leftovers })), ["Onions"], { breakfast: {}, main: {}, snack: {}, ...kinds }, twoMeals)
      .map((e) => `${e.day} ${e.recipe_slug}${e.leftovers ? " leftovers" : ""}`);
  const main = (...s: string[]) => ({ main: Object.fromEntries(s.map((x) => [x, "dinner"])) });

  it("uses one dish for the meal and its leftovers, and it must serve two", () => {
    expect(run([dish("old", 500, true, 2), dish("single", 500), dish("double", 560, false, 2)], [[1, "dinner", "old"], [2, "lunch", "old", true]], main("old", "single", "double"))).toEqual(["1 double", "2 double leftovers"]);
  });
  it("prefers a dish not in the week yet, then the closest calories, then the slug", () => {
    const list = [dish("old", 500, true), dish("here", 500), dish("far", 600), dish("b", 540), dish("a", 460)];
    expect(run(list, [[1, "lunch", "old"], [3, "lunch", "here"]], main("old", "here", "far", "b", "a"))).toEqual(["1 a", "3 here"]);
    expect(run(list.slice(0, 2), [[1, "lunch", "old"], [3, "lunch", "here"]], main("old", "here"))).toEqual(["1 here", "3 here"]);
  });
  it("never puts a dish twice on one day", () => {
    expect(run([dish("old", 500, true), dish("here", 500)], [[1, "lunch", "old"], [1, "dinner", "here"]], main("old", "here"))).toEqual(["1 old", "1 here"]);
  });
  it("tries day by day when nothing fits all of them; leftovers are then cooked fresh", () => {
    // Only one dish, and it is already on day 1: day 1 stays, day 2 becomes a fresh dish.
    expect(run([dish("old", 500, true, 2), dish("here", 500, false, 2)], [[1, "lunch", "here"], [1, "dinner", "old"], [2, "lunch", "old", true]], main("old", "here"))).toEqual(["1 here", "1 old", "2 here"]);
    // The other way round, the day that stays has nothing left over to eat, so it is cooked.
    expect(run([dish("old", 500, true, 2), dish("here", 500, false, 2)], [[1, "dinner", "old"], [2, "lunch", "old", true], [2, "dinner", "here"]], main("old", "here"))).toEqual(["1 here", "2 old", "2 here"]);
  });
  it("widens the calories once, to 45%, and no further", () => {
    expect(run([dish("old", 500, true), dish("wide", 720)], [[1, "lunch", "old"]], main("old", "wide"))).toEqual(["1 wide"]);
    expect(run([dish("old", 500, true), dish("wide", 730)], [[1, "lunch", "old"]], main("old", "wide"))).toEqual(["1 old"]);
  });
  it("keeps to the same kind of breakfast and snack, with the approved exceptions", () => {
    const list = [dish("old", 300, true), dish("new", 300)];
    const b = (kind: string, two = false) => run(list, [[1, "breakfast", "old"]], { breakfast: { old: "full", new: kind } }, two)[0];
    expect([b("light"), b("light", true), b("full", true), b("sweet")]).toEqual(["1 new", "1 old", "1 new", "1 old"]);
    const s = (from: string, to: string) => run(list, [[1, "snack1", "old"]], { snack: { old: from, new: to } })[0];
    expect([s("sweet", "fruit"), s("dip", "eggs"), s("sweet", "dip"), s("drink", "sweet")]).toEqual(["1 new", "1 new", "1 old", "1 old"]);
  });
});

describe("every plan with every food they may not like", () => {
  it("has a kind for every recipe, in the group it is served in", () => {
    for (const p of MEAL_PLAN_CATALOG) {
      const k = DISH_KINDS[p.slug]!;
      expect(Object.keys({ ...k.breakfast, ...k.main, ...k.snack }).sort(), p.slug).toEqual(p.recipes.map((r) => r.slug).sort());
      for (const r of p.recipes) expect(k[r.meal === "breakfast" || r.meal === "snack" ? r.meal : "main"][r.slug], `${p.slug} ${r.slug}`).toBeTruthy();
    }
  });

  it("swaps or tags every dish that has it, inside the plan, once a day, with real leftovers, the same each time", () => {
    const bad = new Set<string>();
    const total: Record<string, { swapped: number; tagged: number }> = {};
    for (const rhythm of RHYTHMS) for (const p of MEAL_PLAN_CATALOG) {
      const recipes = new Map(p.recipes.map((r) => [r.slug, r]));
      const before = weekOf(p, rhythm, []).save.week;
      const sum = (total[rhythm] ??= { swapped: 0, tagged: 0 });
      // One at a time, and three at once.
      for (const foods of [...FOODS.map((f) => [f]), ...FOODS.map((f, i) => [f, FOODS[(i + 7) % 30]!, FOODS[(i + 18) % 30]!])]) {
        const tag = `${p.slug} ${rhythm} ${foods}`;
        const m = weekOf(p, rhythm, foods);
        const { week } = m.save;
        if (JSON.stringify(weekOf(p, rhythm, foods)) !== JSON.stringify(m)) bad.add(`${tag} changed`);
        if (/"kcal"|calories/i.test(JSON.stringify(m))) bad.add(`${tag} sends calories`);
        week.forEach((e, i) => {
          const was = before[i]!;
          const r = e.recipe ? recipes.get(e.recipe) : undefined;
          if (e.day !== was.day || e.slot !== was.slot) bad.add(`${tag} moved a dish`);
          if (e.recipe && !r) bad.add(`${tag} ${e.recipe} is not in the plan`);
          if (e.leftovers && !week.some((x) => x.recipe === e.recipe && x.day < e.day)) bad.add(`${tag} day ${e.day} leftovers of nothing`);
          if (week.some((x, k) => k !== i && x.day === e.day && x.recipe && x.recipe === e.recipe)) bad.add(`${tag} day ${e.day} twice ${e.recipe}`);
          const had = !!was.recipe && dislikedIn(recipes.get(was.recipe)!, foods).length > 0;
          if (!had && JSON.stringify(e) !== JSON.stringify(was)) bad.add(`${tag} changed a dish without it`);
          if (had && foods.length === 1) sum[e.recipe === was.recipe ? "tagged" : "swapped"]++;
        });
        // What the page shows: tagged exactly when the dish has it.
        for (const x of m.days.flatMap((d) => d.meals)) {
          const has = dislikedIn(x, foods);
          const kept = week.some((e) => e.recipe && dislikedIn(recipes.get(e.recipe)!, foods).length && recipes.get(e.recipe)!.ingredients.join() === x.ingredients.join());
          if (kept !== !!x.contains || (has.length > 0 && !x.contains)) bad.add(`${tag} ${x.name} shown without its tag`);
        }
      }
    }
    expect([...bad]).toEqual([]);
    const share = (r: string) => total[r]!.swapped / (total[r]!.swapped + total[r]!.tagged);
    expect(share("3-meals-snacks")).toBeGreaterThan(0.95);
    expect(share("3-meals")).toBeGreaterThan(0.95);
    expect(share("2-meals")).toBeGreaterThan(0.9);
  }, 120_000);

  it("keeps the label line or coconut tag on every flagged dish, for every allergy the plan is free of", () => {
    const bad = new Set<string>();
    for (const p of MEAL_PLAN_CATALOG) {
      const flags = new Map(p.recipes.map((r) => [r.slug, recipeLabels([r]).contains]));
      const bySteps = new Map(p.recipes.map((r) => [`${r.ingredients.join()}|${r.steps.map(quizDayWords).join()}`, r.slug]));
      for (const pick of p.free_from) for (const food of FOODS) for (const rhythm of ["3-meals-snacks", "2-meals"]) {
        for (const x of weekOf(p, rhythm, [food], [pick]).days.flatMap((d) => d.meals)) {
          if (!x.ingredients.length) continue;
          const slug = bySteps.get(`${x.ingredients.join()}|${x.steps.join()}`)!;
          if (flags.get(slug)!.includes(pick) && !x.labelChecks.length && !x.coconut) bad.add(`${p.slug} ${pick} ${food} ${slug}`);
          if (x.coconut && /coconut/i.test(x.contains ?? "")) bad.add(`${p.slug} ${slug} says coconut twice`);
        }
      }
    }
    expect([...bad]).toEqual([]);
  }, 180_000);

  it("a swapped dish is that recipe in full, in the old one's place, and the photos follow it", () => {
    const p = MEAL_PLAN_CATALOG.find((x) => x.slug === "classic-build")!;
    const lunch = p.entries.find((e) => e.week === 1 && e.day === 1 && e.slot === "lunch")!;
    const before = weekOf(p, "2-meals", []);
    const after = weekOf(p, "2-meals", ["Onions"]);
    const now = p.recipes.find((r) => r.slug === after.save.week.find((e) => e.day === 1 && e.slot === "lunch")!.recipe)!;
    expect(now.slug).not.toBe(lunch.recipe_slug);
    const shown = after.days[0]!.meals[0]!;
    expect(shown).toMatchObject({ slot: "Main", name: now.name, time: now.time, photo: now.slug, ingredients: now.ingredients, steps: now.steps.map(quizDayWords) });
    expect(after.photo).toBe(now.slug);
    expect(after.days.map((d) => d.meals.map((m) => m.slot))).toEqual(before.days.map((d) => d.meals.map((m) => m.slot)));
    expect(after.save.dislikes).toEqual(["Onions"]);
  });
});
