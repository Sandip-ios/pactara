import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import colors from "../explore/recipe-colors.json";
import { brandCheckFoods, brandCheckNote } from "../explore/explore-meals";
import { lineRows } from "../explore/explore-wall";
import {
  ingredientItem,
  mainIngredient,
  mealLineParts,
  mealTileLabel,
  packMeals,
  unpackMeals,
  minutesLabel,
  recipeMinutes,
  dislikedFoodsIn,
  type WallMeal,
} from "../explore/explore-meals";
import {
  exerciseChoices,
  indexAfterChoice,
  mealChoices,
  mealSimilarity,
  nearCopies,
  exerciseSimilarity,
} from "../explore/explore-similar";
import {
  BLOCK,
  buildWall,
  chipsFor,
  chipsLabel,
  exerciseLineParts,
  exerciseMatches,
  isBigAt,
  mealMatches,
  mosaicCells,
  shownCount,
  spreadOut,
  tabsFor,
  toggleChip,
  type WallExercise,
} from "../explore/explore-wall";
import { exploreIndex, recipeMealId, recipeSnapshot } from "../explore/explore.server";

const meal = (s: string, over: Partial<WallMeal> = {}): WallMeal => ({
  s,
  n: s.replace(/-/g, " "),
  t: "d",
  m: 30,
  k: 500,
  p: 35,
  i: "Chicken",
  f: "",
  c: "aa8844",
  ...over,
});
const ex = (id: string, over: Partial<WallExercise> = {}): WallExercise => ({
  id,
  name: id,
  muscles: ["chest"],
  equipment: "dumbbell",
  level: "beginner",
  img: `/${id}.webp`,
  img2: `/${id}-2.webp`,
  ...over,
});
const adult = { meals: true, teen: false };

describe("wall tiles", () => {
  it("reads the hands-on time", () => {
    expect(recipeMinutes("35 min")).toBe(35);
    expect(recipeMinutes("1 hour 15 min")).toBe(75);
    expect(recipeMinutes("5 min, plus overnight")).toBe(5);
    expect(recipeMinutes("8 hours on low")).toBe(480);
    expect(minutesLabel(5)).toBe("5 min");
    expect(minutesLabel(75)).toBe("1 hr 15 min");
    expect(minutesLabel(0)).toBe("No cooking");
  });
  it("small meal tile: protein from 20 g, otherwise the time; the time when a time filter is on; never numbers under 18", () => {
    expect(mealTileLabel(meal("a", { p: 46, m: 25 }), false)).toBe("46 g protein");
    expect(mealTileLabel(meal("a", { p: 19, m: 5 }), false)).toBe("5 min");
    expect(mealTileLabel(meal("a", { p: 46, m: 25 }), true)).toBe("25 min");
    const { k: _k, p: _p, ...teen } = meal("a", { m: 25 });
    expect(mealTileLabel(teen, false)).toBe("25 min");
    expect(mealLineParts(meal("a", { m: 25, k: 500, p: 46 }))).toEqual([
      "25 min",
      "500 cal",
      "46 g protein",
    ]);
    expect(mealLineParts(teen)).toEqual(["25 min", "Dinner"]);
    expect(
      exerciseLineParts(ex("a", { muscles: ["chest", "triceps"], equipment: "bodyweight" })),
    ).toEqual(["Chest and triceps", "No equipment", "Beginner"]);
  });
  it("packs the list and gets the same list back, with numbers only when they were there", () => {
    const { k: _k, p: _p, ...teen } = meal("b", { i: null, h: 1 });
    const list = [meal("a", { f: "vVc", h: 1 }), meal("c", { i: null })];
    expect(unpackMeals(packMeals(list))).toEqual(list);
    expect(unpackMeals(packMeals([teen]))).toEqual([teen]);
    expect(packMeals([teen])).not.toMatch(/500|35/);
  });
  it("finds the main ingredient and splits an ingredient line", () => {
    expect(
      mainIngredient({ name: "Grilled chicken with baby potatoes and broccoli", ingredients: [] }),
    ).toBe("Chicken");
    expect(
      mainIngredient({ name: "Sunday roast", ingredients: ["400 g beef chuck", "2 potatoes"] }),
    ).toBe("Beef");
    expect(ingredientItem("200 g (7 oz) chicken breast, sliced")).toEqual({
      amount: "200 g (7 oz)",
      name: "Chicken breast, sliced",
    });
    expect(ingredientItem("Garlic powder, lemon, salt and pepper")).toEqual({
      amount: "",
      name: "Garlic powder, lemon, salt and pepper",
    });
  });
  it("knows the foods people can dislike, and that seasoning is not the vegetable", () => {
    const r = {
      name: "Steak",
      ingredients: ["200 g sirloin steak", "1 tbsp olive oil, salt and pepper"],
      steps: [],
      notes: [],
    };
    expect(dislikedFoodsIn(r)).toEqual(["Beef"]);
    expect(
      dislikedFoodsIn({ ...r, name: "Salad", ingredients: ["1 red pepper, sliced", "6 olives"] }),
    ).toEqual(["Olives", "Peppers"]);
  });
});

describe("chips", () => {
  it("shows the right chips per tab, without High protein under 18 and without meal chips when meals are off", () => {
    expect(chipsFor("explore", [], adult).map((c) => c.label)).toEqual([
      "High protein",
      "Glutes",
      "15 min or less",
      "Dumbbells",
      "Vegetarian",
      "Core",
      "Dinner",
      "No equipment",
    ]);
    expect(chipsFor("meals", [], adult).map((c) => c.label)).toEqual([
      "Breakfast",
      "Lunch",
      "Dinner",
      "Snacks",
      "High protein",
      "15 min or less",
      "30 min or less",
      "Vegetarian",
      "Vegan",
      "Low carb",
    ]);
    expect(chipsFor("exercises", [], adult).map((c) => c.label)).toEqual([
      "Today's workouts",
      "Glutes",
      "Legs",
      "Chest",
      "Back",
      "Shoulders",
      "Arms",
      "Core",
      "Dumbbells",
      "Barbell",
      "No equipment",
      "Beginner",
    ]);
    expect(chipsFor("meals", [], { meals: true, teen: true }).some((c) => c.id === "protein")).toBe(
      false,
    );
    expect(chipsFor("explore", [], { meals: false, teen: false }).map((c) => c.label)).toEqual([
      "Glutes",
      "Dumbbells",
      "Core",
      "No equipment",
    ]);
    expect(tabsFor({ meals: false, teen: false })).toEqual(["explore", "exercises", "plans"]);
    expect(tabsFor({ meals: true, teen: false })).toEqual(["explore", "meals", "exercises", "plans"]);
  });
  it("one choice per group, groups add up, tapping an active chip clears it", () => {
    expect(toggleChip([], "dinner")).toEqual(["dinner"]);
    expect(toggleChip(["dinner"], "protein")).toEqual(["dinner", "protein"]);
    expect(toggleChip(["dinner", "protein"], "lunch")).toEqual(["protein", "lunch"]);
    expect(toggleChip(["dinner", "protein"], "dinner")).toEqual(["protein"]);
    expect(toggleChip(["t15"], "t30")).toEqual(["t30"]);
    expect(chipsLabel(["dinner", "protein"])).toBe("Dinner + high protein");
  });
  it("on Explore a meal chip leaves only meals and drops the exercise chips, and the other way round", () => {
    expect(chipsFor("explore", ["dinner"], adult).map((c) => c.id)).toEqual([
      "protein",
      "t15",
      "vegetarian",
      "dinner",
    ]);
    expect(chipsFor("explore", ["glutes"], adult).map((c) => c.id)).toEqual([
      "glutes",
      "dumbbells",
      "core",
      "none",
    ]);
    expect(toggleChip(["dinner"], "glutes")).toEqual(["glutes"]);
    const wall = buildWall({
      tab: "explore",
      chips: ["dinner"],
      meals: [meal("a"), meal("b", { t: "l" })],
      exercises: [ex("x")],
      seed: "s",
    });
    expect(wall.map((w) => w.key)).toEqual(["m.a"]);
    expect(
      buildWall({
        tab: "explore",
        chips: ["glutes"],
        meals: [meal("a")],
        exercises: [ex("x"), ex("y", { muscles: ["glutes"] })],
        seed: "s",
      }).map((w) => w.key),
    ).toEqual(["e.y"]);
  });
  it("matches what each chip says", () => {
    expect(mealMatches(meal("a", { p: 30 }), "protein")).toBe(true);
    expect(mealMatches(meal("a", { p: 29 }), "protein")).toBe(false);
    const { p: _p, ...noNumbers } = meal("a");
    expect(mealMatches(noNumbers, "protein")).toBe(false);
    expect(mealMatches(meal("a", { m: 15 }), "t15")).toBe(true);
    expect(mealMatches(meal("a", { m: 16 }), "t15")).toBe(false);
    expect(mealMatches(meal("a", { f: "vV" }), "vegan")).toBe(true);
    expect(exerciseMatches(ex("a", { muscles: ["hamstrings"] }), "legs")).toBe(true);
    expect(exerciseMatches(ex("a", { muscles: ["biceps"] }), "arms")).toBe(true);
    expect(exerciseMatches(ex("a", { equipment: "bodyweight" }), "none")).toBe(true);
    expect(exerciseMatches(ex("a", { level: "advanced" }), "beginner")).toBe(false);
  });
});

describe("mosaic", () => {
  it("lays a block of 12 as 2x2 left, row of three, 2x2 right, row of three, with no hole", () => {
    const cells = mosaicCells(12);
    expect(cells.filter((c) => c.big).map((c) => [c.col, c.row])).toEqual([
      [1, 1],
      [2, 4],
    ]);
    expect(cells.map((c) => `${c.col}${c.row}${c.big ? "B" : ""}`)).toEqual([
      "11B",
      "31",
      "32",
      "13",
      "23",
      "33",
      "24B",
      "14",
      "15",
      "16",
      "26",
      "36",
    ]);
  });
  it("never leaves a hole inside the grid, whatever the count (0, 1, 2, 5 and everything up to 40)", () => {
    for (let n = 0; n <= 40; n++) {
      const cells = mosaicCells(n);
      expect(cells).toHaveLength(n);
      const taken = new Set<string>();
      let rows = 0;
      for (const c of cells)
        for (let dx = 0; dx < (c.big ? 2 : 1); dx++)
          for (let dy = 0; dy < (c.big ? 2 : 1); dy++) {
            const key = `${c.col + dx},${c.row + dy}`;
            expect(taken.has(key), `overlap ${n} ${key}`).toBe(false);
            expect(c.col + dx).toBeLessThanOrEqual(3);
            taken.add(key);
            rows = Math.max(rows, c.row + dy);
          }
      // Every row is full except possibly the last, which fills from the left.
      for (let row = 1; row <= rows; row++) {
        const filled = [1, 2, 3].filter((col) => taken.has(`${col},${row}`));
        if (row < rows) expect(filled, `hole ${n} row ${row}`).toEqual([1, 2, 3]);
        else expect(filled, `gap ${n} last row`).toEqual([1, 2, 3].slice(0, filled.length));
      }
      cells.forEach((c, i) => expect(isBigAt(i, n)).toBe(c.big));
    }
    expect(mosaicCells(1).map((c) => c.big)).toEqual([false]);
    expect(mosaicCells(2).map((c) => c.big)).toEqual([false, false]);
    expect(mosaicCells(5).map((c) => c.big)).toEqual([true, false, false, false, false]);
  });
  it("adds tiles in whole blocks", () => {
    expect(shownCount(36, 500)).toBe(36);
    expect(shownCount(37, 500)).toBe(48);
    expect(shownCount(36, 17)).toBe(17);
    expect(BLOCK).toBe(12);
  });
});

describe("the wall's order", () => {
  const ingredients = ["Chicken", "Beef", "Salmon", "Tofu", "Eggs", "Oats", "Lentils", "Turkey"];
  const meals = Array.from({ length: 140 }, (_, i) =>
    meal(`meal-${i}`, { i: ingredients[i % 8]!, t: (["b", "l", "d", "d", "s"] as const)[i % 5]! }),
  );
  const muscles = ["chest", "back", "glutes", "quads", "abs", "shoulders"];
  const exercises = Array.from({ length: 200 }, (_, i) =>
    ex(`ex-${i}`, { muscles: [muscles[i % 6]!], img2: i % 4 === 0 ? null : `/ex-${i}-2.webp` }),
  );
  const wall = buildWall({
    tab: "explore",
    chips: [],
    meals,
    exercises,
    seed: "member:2026-12-26",
  });

  it("mixes about 60% meals and 40% exercises and uses every meal", () => {
    const m = wall.filter((w) => w.kind === "meal").length,
      e = wall.length - m;
    expect(m).toBe(140);
    expect(e).toBe(100);
    expect(new Set(wall.map((w) => w.key)).size).toBe(wall.length);
  });
  it("starts with a meal as the first 2x2 and a moving exercise as the second, in every full block", () => {
    for (let start = 0; start + BLOCK <= 120; start += BLOCK) {
      const first = wall[start]!,
        second = wall[start + 6]!;
      expect(first.kind).toBe("meal");
      expect(second.kind).toBe("exercise");
      if (second.kind === "exercise") expect(second.ex.img2).not.toBeNull();
    }
  });
  it("never puts two meals with the same main ingredient next to each other", () => {
    const row = wall
      .filter((w) => w.kind === "meal")
      .map((w) => (w.kind === "meal" ? w.meal.i : null));
    for (let i = 1; i < row.length; i++) expect(row[i], `at ${i}`).not.toBe(row[i - 1]);
    const spread = spreadOut(
      ["a1", "a2", "a3", "b1", "b2", "c1"],
      (x) => x[0]!,
      () => "",
      1,
    );
    for (let i = 1; i < spread.length - 1; i++) expect(spread[i]![0]).not.toBe(spread[i - 1]![0]);
  });
  it("is the same all day and different the next day", () => {
    const again = buildWall({
      tab: "explore",
      chips: [],
      meals,
      exercises,
      seed: "member:2026-12-26",
    });
    const tomorrow = buildWall({
      tab: "explore",
      chips: [],
      meals,
      exercises,
      seed: "member:2026-12-27",
    });
    expect(again.map((w) => w.key)).toEqual(wall.map((w) => w.key));
    expect(tomorrow.map((w) => w.key)).not.toEqual(wall.map((w) => w.key));
  });
  it("shows exercises only when there are no meals (switched off or not loaded), and meals only on the Meals tab", () => {
    expect(
      buildWall({ tab: "explore", chips: [], meals: null, exercises, seed: "s" }).every(
        (w) => w.kind === "exercise",
      ),
    ).toBe(true);
    expect(buildWall({ tab: "meals", chips: [], meals: null, exercises, seed: "s" })).toEqual([]);
    expect(
      buildWall({ tab: "meals", chips: [], meals, exercises, seed: "s" }).every(
        (w) => w.kind === "meal",
      ),
    ).toBe(true);
    const onlyExercises = buildWall({ tab: "exercises", chips: [], meals, exercises, seed: "s" });
    expect(onlyExercises).toHaveLength(200);
    onlyExercises.forEach((w, i) => {
      if (isBigAt(i, 200) && w.kind === "exercise") expect(w.ex.img2).not.toBeNull();
    });
  });
});

describe("more like this", () => {
  const tapped = meal("chicken-rice-bowl", {
    n: "Chicken rice bowl",
    i: "Chicken",
    t: "d",
    p: 46,
    m: 25,
    f: "c",
  });
  const all = [
    tapped,
    meal("beef-stew", { n: "Beef stew", i: "Beef", t: "d", p: 40 }),
    meal("chicken-salad", { n: "Chicken salad", i: "Chicken", t: "l", p: 44 }),
    meal("chicken-rice-bowls-with-beans", {
      n: "Chicken rice bowls with beans",
      i: "Chicken",
      t: "d",
      p: 45,
    }),
    meal("chicken-curry", { n: "Chicken curry", i: "Chicken", t: "d", p: 20 }),
    meal("oats", { n: "Protein oats", i: "Oats", t: "b", p: 30, m: 5, f: "v" }),
  ];
  it("ranks the same main ingredient first, then the same meal type", () => {
    expect(mealSimilarity(tapped, all[3]!)).toBeGreaterThan(mealSimilarity(tapped, all[2]!));
    expect(mealSimilarity(tapped, all[2]!)).toBeGreaterThan(mealSimilarity(tapped, all[1]!));
    expect(mealSimilarity(tapped, all[1]!)).toBeGreaterThan(mealSimilarity(tapped, all[5]!));
    const { choices } = mealChoices(tapped, all, []);
    const similar = choices.find((c) => c.id === "similar")!.items.map((m) => m.s);
    expect(similar[0]).toBe("chicken-rice-bowl");
    expect(similar).not.toContain("oats");
    expect(similar.indexOf("chicken-salad")).toBeLessThan(similar.indexOf("beef-stew"));
  });
  it("never shows near copies back to back when it can avoid it", () => {
    expect(nearCopies("Chicken rice bowl", "Chicken rice bowls with beans")).toBe(true);
    expect(nearCopies("Chicken rice bowl", "Chicken curry")).toBe(false);
    const similar = mealChoices(tapped, all, []).choices[0]!.items.map((m) => m.s);
    expect(similar[1]).not.toBe("chicken-rice-bowls-with-beans");
  });
  it("offers only choices that fit the meal and have another result, and opens on the wall's chips", () => {
    const { choices, open } = mealChoices(tapped, all, ["dinner", "protein"]);
    expect(choices.map((c) => c.label)).toEqual([
      "Similar",
      "Dinner + high protein",
      "With chicken",
      "High protein",
      "30 min or less",
      "Dinner",
    ]);
    expect(open).toBe("wall");
    expect(choices.every((c) => c.items[0]!.s === "chicken-rice-bowl")).toBe(true);
    expect(mealChoices(tapped, all, []).open).toBe("similar");
  });
  it("under 18 (no numbers in the list) gets no protein choice and no protein in the ranking", () => {
    const strip = ({ k: _k, p: _p, ...m }: WallMeal): WallMeal => m;
    const teenAll = all.map(strip);
    const { choices } = mealChoices(teenAll[0]!, teenAll, []);
    expect(choices.map((c) => c.label)).toEqual([
      "Similar",
      "With chicken",
      "30 min or less",
      "Dinner",
    ]);
    expect(mealSimilarity(teenAll[0]!, teenAll[4]!)).toBe(mealSimilarity(teenAll[0]!, teenAll[3]!));
  });
  it("exercises: shared main muscle, then the muscle family, then equipment", () => {
    const press = ex("press", { muscles: ["chest", "triceps"], equipment: "barbell" });
    const fly = ex("fly", { muscles: ["chest"], equipment: "dumbbell" });
    const dip = ex("dip", { muscles: ["triceps"], equipment: "bodyweight" });
    const raise = ex("raise", { muscles: ["shoulders"], equipment: "barbell" });
    const squat = ex("squat", { muscles: ["quads"], equipment: "barbell", level: "intermediate" });
    expect(exerciseSimilarity(press, fly)).toBeGreaterThan(exerciseSimilarity(press, dip));
    expect(exerciseSimilarity(press, dip)).toBeGreaterThan(exerciseSimilarity(press, raise));
    expect(exerciseSimilarity(press, raise)).toBeGreaterThan(exerciseSimilarity(press, squat));
    const { choices } = exerciseChoices(press, [press, fly, dip, raise, squat], []);
    expect(choices.map((c) => c.label)).toEqual([
      "Similar",
      "Chest",
      "Triceps",
      "Barbell",
      "Beginner",
    ]);
    expect(choices[0]!.items.map((e) => e.id)).toEqual(["press", "fly", "dip", "raise"]);
  });
  it("changing the choice keeps the item on screen if it belongs there, otherwise goes back to the tapped one", () => {
    const same = (a: string, b: string) => a === b;
    expect(indexAfterChoice(["tapped", "a", "b"], "b", same)).toBe(2);
    expect(indexAfterChoice(["tapped", "a"], "b", same)).toBe(0);
  });
});

describe("the catalog on the wall", () => {
  const index = exploreIndex();
  it("has every recipe once, with one set of numbers, a glow color and both small photos", () => {
    expect(index.size).toBe(512);
    const glow = colors as Record<string, string>;
    for (const [slug, x] of index) {
      expect(glow[slug], slug).toMatch(/^[0-9a-f]{6}$/);
      expect(x.wall.k, slug).toBe(x.recipe.kcal);
      expect(x.wall.p, slug).toBe(x.recipe.protein_g);
      for (const folder of ["meal-photos-s", "meal-photos-m"])
        expect(
          existsSync(join(process.cwd(), "public", folder, `${slug}.webp`)),
          `${folder}/${slug}`,
        ).toBe(true);
    }
    expect(Object.keys(glow)).toHaveLength(512);
  });
  it("keeps the small photos small and as new as the originals (run scripts/make-small-photos.ts after changing a photo)", () => {
    const dir = (f: string) => join(process.cwd(), "public", f);
    for (const [folder, max] of [
      ["meal-photos-s", 14_000],
      ["meal-photos-m", 42_000],
    ] as const) {
      const files = readdirSync(dir(folder));
      expect(files).toHaveLength(512);
      for (const f of files) {
        expect(statSync(join(dir(folder), f)).size, `${folder}/${f}`).toBeLessThan(max);
        expect(
          statSync(join(dir(folder), f)).mtimeMs,
          `${folder}/${f} is older than its original`,
        ).toBeGreaterThanOrEqual(statSync(join(dir("meal-photos"), f)).mtimeMs);
      }
    }
  });
  it("saves a recipe as a meal with its name, type, ingredients and numbers, and never numbers for under 18", async () => {
    const r = index.get("grilled-chicken-with-baby-potatoes-and-broccoli")!.recipe;
    const { name, snapshot } = recipeSnapshot(r, false);
    expect(name).toBe("Grilled chicken with baby potatoes and broccoli");
    expect(snapshot.type).toBe("Dinner");
    expect(snapshot.items[0]).toEqual({ name: "Chicken breast", amount: "200 g (7 oz)" });
    expect(snapshot.totals).toEqual({ calories: 660, protein: 57, carbs: 66, fat: 20 });
    expect(snapshot.recipeSlug).toBe(r.slug);
    const teen = recipeSnapshot(r, true).snapshot;
    expect(teen.totals).toBeUndefined();
    expect(JSON.stringify(teen)).not.toMatch(/660|"protein":57/);
    for (const x of index.values())
      expect(recipeSnapshot(x.recipe, false).name.length, x.recipe.slug).toBeLessThanOrEqual(60);
  });
  it("gives the same meal id for the same member and recipe, so a second save cannot make a second meal", async () => {
    const a = await recipeMealId("663d727e-70c8-49e0-8bab-65d4049a900e", "berry-protein-oats");
    expect(a).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await recipeMealId("663d727e-70c8-49e0-8bab-65d4049a900e", "berry-protein-oats")).toBe(
      a,
    );
    expect(await recipeMealId("663d727e-70c8-49e0-8bab-65d4049a900e", "chocolate-milk")).not.toBe(
      a,
    );
    expect(
      await recipeMealId("00000000-0000-4000-8000-000000000000", "berry-protein-oats"),
    ).not.toBe(a);
  });
});

describe("the line under the name in More like this", () => {
  it("puts as many values on a row as fit, dots only between two values of a row", () => {
    // "Glutes and quads · Dumbbells · Intermediate" on a 320px phone: the third value moves down whole.
    expect(lineRows([118, 80, 92], 17, 256)).toEqual([[0, 1], [2]]);
    expect(lineRows([118, 80, 92], 17, 330)).toEqual([[0, 1, 2]]);
    expect(lineRows([118, 80, 92], 17, 100)).toEqual([[0], [1], [2]]);
    // Exactly fits, and one value wider than the row gets its own row.
    expect(lineRows([100, 83], 17, 200)).toEqual([[0, 1]]);
    expect(lineRows([300, 40, 40], 17, 200)).toEqual([[0], [1, 2]]);
    expect(lineRows([], 17, 200)).toEqual([]);
  });
});

describe("which foods get a Check the label line", () => {
  const r = (ingredients: string[], notes: { label: string | null; text: string }[] = []) => ({
    ingredients,
    notes,
  });
  it("names only what the recipe really has", () => {
    expect(brandCheckNote(r(["1 tbsp olive oil, chili powder, cumin"]), 1)?.text).toBe(
      "chili powder can vary by brand, so make sure it fits what you avoid.",
    );
    expect(
      brandCheckNote(r(["1 tsp chili powder", "120 g (1/2 cup) salsa and 1/2 avocado"]), 2)?.text,
    ).toBe("chili powder and salsa can vary by brand, so make sure it fits what you avoid.");
    expect(brandCheckFoods(r(["chili powder", "salsa", "2 tbsp guacamole"]))).toEqual([
      "chili powder",
      "salsa",
      "guacamole",
    ]);
    expect(brandCheckNote(r(["chili powder", "salsa", "2 tbsp guacamole"]), 1)?.text).toMatch(
      /^chili powder, salsa and guacamole can vary/,
    );
    expect(brandCheckNote(r(["150 g chicken breast", "1 tsp chili flakes"]), 3)).toBeNull();
  });
  it("only for members who avoid something", () => {
    expect(brandCheckNote(r(["1 tsp chili powder"]), 0)).toBeNull();
    expect(brandCheckNote(r(["1 tsp chili powder"]), 1)?.label).toBe("Check the label");
  });
  it("not for a salsa or guacamole the recipe has you make", () => {
    expect(brandCheckFoods(r(["For the salsa: 2 tomatoes, 1/4 onion, lime"]))).toEqual([]);
    expect(brandCheckFoods(r(["salsa (tomato, onion, cilantro, lime)"]))).toEqual([]);
    expect(brandCheckFoods(r(["homemade guacamole"]))).toEqual([]);
    expect(brandCheckFoods(r(["To serve: salsa and lettuce"]))).toEqual(["salsa"]);
    expect(brandCheckFoods(r(["taco seasoning: 1 tsp chili powder, 1 tsp cumin"]))).toEqual([
      "chili powder",
    ]);
  });
  it("not when the recipe's own label note already covers it", () => {
    const own = [{ label: "Label check", text: "chili seasoning without wheat or mustard." }];
    expect(brandCheckFoods(r(["chili powder, cumin"], own))).toEqual([]);
    expect(brandCheckFoods(r(["chili powder, cumin", "60 g (1/4 cup) salsa"], own))).toEqual([
      "salsa",
    ]);
  });
});
