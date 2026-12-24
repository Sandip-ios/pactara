import { describe, expect, it } from "vitest";
import { importForViewer, shapeImportResult, type ImportExercise, type ImportResult } from "../instagram-import";
import {
  COVER_OPEN_MS, FRAME_DELAY_MS, MIN_COVER_MS, WAITING, countUpProgress, coverShape, foodRowEmoji, foodsInDisplayOrder, importErrorView, importReveal, nextWaitingChange, revealDose, revealFit, revealLandedAt, revealRowHeight, revealSummary, waitingStep,
} from "../import-reveal";

const exercise = (name: string, sets = 3, reps = "10"): ImportExercise => ({ name, sets, reps, exerciseId: null, image: null, primary: [] });
const base: ImportResult = { kind: "workout", title: "Wide back builder", complete: true, missing: "", muscles: [], exercises: [], foods: [] };
const n = (calories: number | null, protein: number | null = null, carbs: number | null = null, fat: number | null = null) => ({ calories, protein, carbs, fat });
const food = (name: string, amount: number, unit: string, nutrition = n(null), section?: string) => ({ name, amount, unit, grams: unit === "g" ? amount : null, nutrition, ...(section ? { section } : {}) });
const meal = (foods: ReturnType<typeof food>[], more: Partial<ImportResult> = {}): ImportResult => ({ ...base, kind: "meal", title: "Chicken rice bowl", foods, ...more });

describe("results: workouts", () => {
  it("shows exercises and sets, and a row per exercise with its dose", () => {
    const r = importReveal({ ...base, exercises: [exercise("Lat Pulldown", 4, "10-12"), exercise("Seated Row", 3, "12"), exercise("Plank", 3, "")] });
    expect(r.title).toBe("Wide back builder");
    expect(r.numbers).toEqual([{ value: 3, label: "exercises" }, { value: 10, label: "sets" }]);
    expect(r.macros).toEqual([]);
    expect(r.rows.map((row) => row.type === "exercise" && [row.name, row.value])).toEqual([["Lat Pulldown", "4 × 10-12"], ["Seated Row", "3 × 12"], ["Plank", "3 sets"]]);
    expect(revealSummary(r)).toBe("Wide back builder. 3 exercises, 10 sets.");
  });

  it("uses the singular for one exercise and one set", () => {
    const r = importReveal({ ...base, exercises: [exercise("Plank", 1, "60 sec")] });
    expect(r.numbers).toEqual([{ value: 1, label: "exercise" }, { value: 1, label: "set" }]);
    expect(revealDose({ sets: 1, reps: "" })).toBe("1 set");
  });

  it("shows days and exercises for a workout split into days, one card per day with up to 4 pictures", () => {
    const six = ["Hack Squat", "Leg Extension", "Walking Lunge", "Leg Press", "Sissy Squat", "Calf Raise"].map((name) => exercise(name));
    const two = [exercise("Romanian Deadlift", 4), exercise("Seated Leg Curl", 4)];
    const r = importReveal({ ...base, title: "Leg split", exercises: [...six, ...two], days: [
      { dayNumber: 1, title: "Leg split: Day 1", focus: "Quads", exercises: six },
      { dayNumber: 2, title: "Leg split: Day 2", focus: "", exercises: two },
    ] });
    expect(r.numbers).toEqual([{ value: 2, label: "days" }, { value: 8, label: "exercises" }]);
    expect(r.rows).toMatchObject([
      { type: "day", dayNumber: 1, name: "Quads", detail: "6 exercises · 18 sets", more: 2 },
      { type: "day", dayNumber: 2, name: "Leg split: Day 2", detail: "2 exercises · 8 sets", more: 0 },
    ]);
    const first = r.rows[0];
    expect(first?.type === "day" && first.thumbs.map((t) => t.name)).toEqual(["Hack Squat", "Leg Extension", "Walking Lunge", "Leg Press"]);
  });
});

describe("results: meals", () => {
  const bowl = () => meal([food("Chicken breast", 200, "g", n(330, 62, 0, 7)), food("White rice", 1, "cup", n(205, 4, 45, 0.4)), food("Avocado", 0.5, "piece", n(120, 1.5, 6, 11))]);

  it("shows calories with 'cal', the macros and a row per food with its amount", () => {
    const r = importReveal(bowl());
    expect(r.numbers).toEqual([{ value: 655, label: "cal" }]);
    expect(r.macros).toEqual([{ value: 68, label: "Protein" }, { value: 51, label: "Carbs" }, { value: 18, label: "Fat" }]);
    expect(r.rows.map((row) => row.type === "food" && [row.name, row.value])).toEqual([["White rice", "1 cup"], ["Chicken breast", "200 g"], ["Avocado", "½ piece"]]);
    expect(revealSummary(r)).toBe("Chicken rice bowl. 655 cal, 68 g protein, 51 g carbs, 18 g fat.");
  });

  it("leaves a missing number out instead of showing 0", () => {
    const r = importReveal(meal([food("Chicken breast", 200, "g", n(330, 62)), food("Hot sauce", 1, "tbsp")]));
    expect(r.numbers).toEqual([{ value: 330, label: "cal" }]);
    expect(r.macros).toEqual([{ value: 62, label: "Protein" }]);
    const none = importReveal(meal([food("Mystery stew", 1, "serving")]));
    expect(none.numbers).toEqual([{ value: 1, label: "food" }]);
    expect(none.macros).toEqual([]);
  });

  it("shows a batch recipe as one serving, labelled per serving", () => {
    const r = importReveal(meal([food("Chicken breast", 1000, "g", n(1650, 310, 0, 35)), food("Potatoes", 1000, "g", n(770, 20, 175, 1))], { title: "Meal prep", servings: 5, servingsSource: "stated" }));
    expect(r.numbers).toEqual([{ value: 484, label: "cal per serving" }]);
    expect(r.macros.map((m) => m.value)).toEqual([66, 35, 7]);
    expect(r.rows.map((row) => row.type === "food" && row.value)).toEqual(["200 g", "200 g"]);
  });

  const day = () => meal([
    food("Oats", 80, "g", n(300, 10, 54, 5), "Breakfast"), food("Blueberries", 0.5, "cup", n(42, 0.5, 11, 0.2), "Breakfast"),
    food("Chicken breast", 200, "g", n(330, 62, 0, 7), "Lunch"), food("Protein shake", 1, "serving", n(null), "Snack"),
  ], { title: "Lean day" });

  it("shows a full day as its meals: calories for the day and a two-line row per part", () => {
    const r = importReveal(day());
    expect(r.numbers).toEqual([{ value: 672, label: "cal for the day" }]);
    expect(r.unit).toBe("meal");
    expect(r.rows).toEqual([
      { type: "meal", emoji: "🍳", name: "Breakfast", detail: "Oats, Blueberries", value: "342 cal", under: null },
      { type: "meal", emoji: "🥗", name: "Lunch", detail: "Chicken breast", value: "330 cal", under: null },
      { type: "meal", emoji: "🍎", name: "Snack", detail: "Protein shake", value: null, under: null },
    ]);
  });

  it("keeps the parts of one recipe as a single meal, a row per food", () => {
    const r = importReveal(meal([food("Chicken", 200, "g", n(330), "Chicken"), food("Potatoes", 300, "g", n(230), "Potatoes")], { recipeParts: true }));
    expect(r.numbers).toEqual([{ value: 560, label: "cal" }]);
    expect(r.rows.every((row) => row.type === "food")).toBe(true);
  });

  const ideas = () => {
    const r = shapeImportResult({ kind: "meal", title: "Food rotation", foods: [], mealIdeas: [
      { title: "Steak & veggies", emoji: "🥩", foods: [{ name: "Sirloin steak", amount: 200, unit: "g", grams: 200, estimated: true }, { name: "Potatoes", amount: 150, unit: "g", grams: 150, estimated: true }, { name: "Asparagus", amount: 6, unit: "piece", grams: 90, estimated: true }] },
      { title: "Salmon tacos", emoji: "🌮", foods: [{ name: "Salmon", amount: 150, unit: "g", grams: 150, estimated: false }] },
    ] });
    const numbers = [[n(400, 50), n(230, 6), n(33, 3)], [n(390, 33)]];
    return { ...r, mealIdeas: r.mealIdeas!.map((i, at) => ({ ...i, foods: i.foods.map((f, fi) => ({ ...f, nutrition: numbers[at]?.[fi] ?? f.nutrition })) })) };
  };

  it("shows meal ideas as a count only, never a summed calorie number, with '~' where the review has it", () => {
    const r = importReveal(ideas());
    expect(r.numbers).toEqual([{ value: 2, label: "meals" }]);
    expect(r.macros).toEqual([]);
    expect(r.rows).toEqual([
      { type: "meal", emoji: "🥩", name: "Steak & veggies", detail: "3 foods", value: "~663 cal", under: "~59 g protein" },
      { type: "meal", emoji: "🌮", name: "Salmon tacos", detail: "1 food", value: "390 cal", under: "33 g protein" },
    ]);
    expect(revealSummary(r)).toBe("Food rotation. 2 meals.");
  });

  it("shows a member under 18 the number of foods and no nutrition anywhere", () => {
    const single = importReveal(importForViewer(bowl(), true));
    expect(single.numbers).toEqual([{ value: 3, label: "foods" }]);
    expect(single.macros).toEqual([]);
    expect(single.rows.map((row) => row.type === "food" && row.value)).toEqual(["1 cup", "200 g", "½ piece"]);
    const fullDay = importReveal(importForViewer(day(), true));
    expect(fullDay.numbers).toEqual([{ value: 4, label: "foods" }]);
    expect(fullDay.rows.every((row) => row.type === "meal" && row.value === null)).toBe(true);
    const rotation = importReveal(importForViewer(ideas(), true));
    expect(rotation.numbers).toEqual([{ value: 2, label: "meals" }]);
    expect(rotation.rows.every((row) => row.type === "meal" && row.value === null && row.under === null)).toBe(true);
    expect(JSON.stringify([single, fullDay, rotation])).not.toMatch(/\bcal\b|g protein/i);
  });
});

describe("food row emojis on dark results only", () => {
  it.each([
    ["Garlic Powder", "🧄"],
    ["Onion Powder", "🧅"],
    ["Light Butter", "🧈"],
    ["Butternut squash", "🍽️"],
    ["Buttermilk", "🥛"],
    ["Coconut milk", "🥥"],
    ["Black Pepper", "🍽️"],
    ["Red pepper flakes", "🌶️"],
    ["Smoked Paprika", "🌶️"],
    ["Chicken broth", "🍲"],
    ["Tomato sauce", "🥫"],
    ["Orange juice", "🍊"],
    ["Italian Herbs", "🌿"],
    ["Cream cheese", "🧀"],
    ["1% Milk", "🥛"],
    ["Uncooked Potatoes", "🥔"],
    ["Rice Powder", "🥣"],
    ["Oat milk", "🥛"],
    ["Fat Free Cottage Cheese", "🧀"],
    ["Grated Parmigiano Reggiano", "🧀"],
    ["Sugar Free BBQ Sauce", "🥫"],
    ["Raw Chicken Breast", "🍗"],
    ["Ground beef", "🥩"],
    ["Goldfish crackers", "🍘"],
    ["Steamed rice", "🍚"],
    ["Graham crackers", "🍘"],
    ["Hamburger bun", "🍞"],
  ])("gives %s %s", (name, emoji) => {
    expect(foodRowEmoji(name)).toBe(emoji);
  });

  it.each([
    ["Eggplants", "🍆"],
    ["Rice cakes", "🍘"],
    ["Eggs", "🥚"],
    ["Mixed vegetables", "🥗"],
    ["Blueberries", "🫐"],
    ["Chilies", "🌶️"],
    ["Almond milk", "🥛"],
    ["Ice cream", "🍨"],
    ["Cream of rice", "🥣"],
    ["Green beans", "🥬"],
    ["Pineapple", "🍍"],
    ["Plain water", "💧"],
    ["Taco seasoning", "🧂"],
  ])("handles plurals and specific-before-general matching for %s", (name, emoji) => {
    expect(foodRowEmoji(name)).toBe(emoji);
  });

  it.each([
    ["Eggplant", "Eggplants", "🍆"],
    ["Aubergine", "Aubergines", "🍆"],
    ["Coconut", "Coconuts", "🥥"],
    ["Green bean", "Green beans", "🥬"],
    ["Bean", "Beans", "🫘"],
    ["Chickpea", "Chickpeas", "🫘"],
    ["Lentil", "Lentils", "🫘"],
    ["Edamame", "Edamame", "🫘"],
    ["Sweet potato", "Sweet potatoes", "🍠"],
    ["Yam", "Yams", "🍠"],
    ["Potato", "Potatoes", "🥔"],
    ["Avocado", "Avocados", "🥑"],
    ["Broccoli", "Broccolis", "🥦"],
    ["Cauliflower", "Cauliflowers", "🥦"],
    ["Carrot", "Carrots", "🥕"],
    ["Corn", "Corns", "🌽"],
    ["Cucumber", "Cucumbers", "🥒"],
    ["Zucchini", "Zucchinis", "🥒"],
    ["Courgette", "Courgettes", "🥒"],
    ["Pickle", "Pickles", "🥒"],
    ["Tomato", "Tomatoes", "🍅"],
    ["Onion", "Onions", "🧅"],
    ["Shallot", "Shallots", "🧅"],
    ["Garlic", "Garlics", "🧄"],
    ["Mushroom", "Mushrooms", "🍄"],
    ["Bell pepper", "Bell peppers", "🫑"],
    ["Red pepper", "Red peppers", "🫑"],
    ["Green pepper", "Green peppers", "🫑"],
    ["Yellow pepper", "Yellow peppers", "🫑"],
    ["Orange pepper", "Orange peppers", "🫑"],
    ["Sweet pepper", "Sweet peppers", "🫑"],
    ["Chili", "Chilies", "🌶️"],
    ["Jalapeno", "Jalapenos", "🌶️"],
    ["Cayenne", "Cayennes", "🌶️"],
    ["Paprika", "Paprikas", "🌶️"],
    ["Spinach", "Spinaches", "🥬"],
    ["Kale", "Kales", "🥬"],
    ["Lettuce", "Lettuces", "🥬"],
    ["Cabbage", "Cabbages", "🥬"],
    ["Asparagus", "Asparaguses", "🥬"],
    ["Slaw", "Slaws", "🥬"],
    ["Greens", "Greens", "🥬"],
    ["Mixed vegetable", "Mixed vegetables", "🥗"],
    ["Veggie", "Veggies", "🥗"],
    ["Salad", "Salads", "🥗"],
    ["Olive", "Olives", "🫒"],
    ["Blueberry", "Blueberries", "🫐"],
    ["Strawberry", "Strawberries", "🍓"],
    ["Raspberry", "Raspberries", "🍓"],
    ["Berry", "Berries", "🍓"],
    ["Banana", "Bananas", "🍌"],
    ["Apple", "Apples", "🍎"],
    ["Lemon", "Lemons", "🍋"],
    ["Lime", "Limes", "🍋"],
    ["Orange", "Oranges", "🍊"],
    ["Mango", "Mangoes", "🥭"],
    ["Pineapple", "Pineapples", "🍍"],
    ["Grape", "Grapes", "🍇"],
    ["Peach", "Peaches", "🍑"],
    ["Watermelon", "Watermelons", "🍉"],
    ["Kiwi", "Kiwis", "🥝"],
    ["Date", "Dates", "🍽️"],
    ["Raisin", "Raisins", "🍽️"],
  ])("matches singular %s and plural %s as %s", (singular, plural, emoji) => {
    expect(foodRowEmoji(singular)).toBe(emoji);
    expect(foodRowEmoji(plural)).toBe(emoji);
  });

  it.each(["Mystery stew", "Dragon fruit", "Dates", "Raisins"])("keeps the plate for unknown or unassigned food %s", (name) => {
    expect(foodRowEmoji(name)).toBe("🍽️");
  });

  it("uses the new icons on food rows", () => {
    const r = importReveal(meal([
      food("Chicken breast", 200, "g", n(330)),
      food("White rice", 1, "cup", n(205)),
      food("Avocado", 0.5, "piece", n(120)),
    ]));
    expect(r.rows.map((row) => row.type === "food" && [row.name, row.emoji])).toEqual([
      ["White rice", "🍚"],
      ["Chicken breast", "🍗"],
      ["Avocado", "🥑"],
    ]);
  });
});

describe("food display order on dark results only", () => {
  const names = (foods: Parameters<typeof foodsInDisplayOrder>[0]) => foodsInDisplayOrder(foods).map((f) => f.name);
  // 24-food regression fixture with seasoning interspersed through the recipe.
  const honeyBBQ = () => meal([
    food("Raw Chicken Breast", 1000, "g", n(1200)),
    food("Garlic powder", 2, "tsp"), food("Smoked paprika", 2, "tsp"),
    food("Cumin", 1, "tsp"), food("Salt", 1, "pinch"), food("Black pepper", 1, "tsp"),
    food("Uncooked Potatoes", 1000, "g", n(700)), food("Onion powder", 1, "tsp"),
    food("1% Milk", 300, "ml", n(200)), food("Fat Free Cottage Cheese", 200, "g", n(300)),
    food("Italian herbs", 1, "tsp"), food("Sugar Free BBQ Sauce", 160, "g", n(50)),
    food("Honey", 60, "g", n(200)), food("Parsley", 10, "g"),
    food("Chili flakes", 1, "tsp"), food("Olive oil", 2, "tbsp"),
    food("Baking powder", 1, "tsp"), food("Baking soda", 1, "tsp"),
    food("Vanilla extract", 1, "tbsp"), food("Plain water", 500, "ml"),
    food("Fresh basil", 5, "g"), food("Cayenne", 2, "g"),
    food("Paprika", 2, "g"), food("Fresh thyme", 5, "g"),
  ], { title: "Honey BBQ Chicken Potatoes", recipeParts: true, servings: 5 });

  it("puts the six biggest main foods first and every seasoning after every main food", () => {
    const recipe = honeyBBQ();
    expect(recipe.foods).toHaveLength(24);
    const r = importReveal(recipe);
    expect(r.rows.map((row) => row.type === "food" && row.name)).toEqual([
      "Raw Chicken Breast", "Uncooked Potatoes", "1% Milk", "Fat Free Cottage Cheese", "Sugar Free BBQ Sauce", "Honey", "Olive oil",
      "Garlic powder", "Smoked paprika", "Cumin", "Salt", "Black pepper", "Onion powder", "Italian herbs", "Parsley", "Chili flakes", "Baking powder", "Baking soda", "Vanilla extract", "Plain water", "Fresh basil", "Cayenne", "Paprika", "Fresh thyme",
    ]);
    expect(revealFit(r, 444)).toEqual({ shown: 6, more: "+ 18 more foods" });
    expect(r.numbers).toEqual([{ value: 530, label: "cal per serving" }]);
  });

  it.each(["rice powder", "protein powder", "whey powder", "bell pepper", "red pepper", "peppers", "salted peanuts", "salted butter", "fresh garlic", "watermelon"])("keeps %s as a main food", (name) => {
    expect(names([food("Salt", 999, "g"), food(name, 50, "g"), food("Chicken", 100, "g")])).toEqual(["Chicken", name, "Salt"]);
  });

  it.each(["garlic powder", "onion powder", "smoked paprika", "cumin", "Italian herbs", "fresh parsley", "chili flakes", "red pepper flakes", "spice blend", "salt", "pepper", "baking powder", "baking soda", "almond extract", "plain water"])("keeps %s in recipe order among seasonings", (name) => {
    expect(names([food(name, 999, "g"), food("Chicken", 100, "g"), food("Salt", 1, "pinch")])).toEqual(["Chicken", name, "Salt"]);
  });

  it.each(["tsp", "teaspoons", "pinch", "pinches"])("treats anything measured in %s as seasoning", (unit) => {
    expect(names([food("Honey", 10, unit), food("Chicken", 1, "g")])).toEqual(["Chicken", "Honey"]);
  });

  it.each([
    "Lemon pepper chicken", "Cilantro lime rice", "Basil pesto", "Cinnamon cereal",
    "Rosemary bread", "Sage sausage", "Dill pickles", "Sea salt crackers", "Mint chocolate",
    "No salt", "low salt", "unsalted", "No salt chicken", "low salt crackers", "unsalted butter",
    ...["green", "yellow", "orange", "sweet", "bell", "red"].flatMap((color) => [`${color} pepper`, `${color} peppers`]),
  ])("keeps %s as a main food, not a seasoning word within a food name", (name) => {
    expect(names([food("Salt", 999, "g"), food(name, 50, "g"), food("Chicken", 100, "g")])).toEqual(["Chicken", name, "Salt"]);
  });

  it.each([
    "Black pepper", "Salt and pepper", "Garlic salt", "Lemon pepper", "Parsley, chopped",
    "Fresh basil leaves", "Cumin (ground)", "Red pepper flakes", "Salt to taste", "Taco seasoning",
    "Parsley chopped dried optional", "Basil fresh", "Cumin ground", "Oregano dried",
  ])("recognizes %s as a seasoning after removing preparation notes", (name) => {
    expect(names([food(name, 999, "g"), food("Chicken", 100, "g"), food("Salt", 1, "pinch")])).toEqual(["Chicken", name, "Salt"]);
  });

  it("still applies the tsp and pinch rule to names that are otherwise main foods", () => {
    expect(names([food("Basil pesto", 1, "tsp"), food("Green peppers", 1, "pinch"), food("Chicken", 100, "g")])).toEqual(["Chicken", "Basil pesto", "Green peppers"]);
  });

  it("compares approximate amounts across supported units", () => {
    expect(names([
      food("Scoop", 1, "scoop"), food("Spoon", 1, "tbsp"), food("Ounce", 1, "oz"),
      food("Milk", 500, "ml"), food("Pound", 1, "lb"), food("Kilogram", 1, "kg"),
      food("Cups", 2, "cups"), food("Piece", 1, "piece"), food("Grams", 50, "g"),
    ])).toEqual(["Kilogram", "Milk", "Cups", "Pound", "Piece", "Grams", "Scoop", "Ounce", "Spoon"]);
  });

  it("keeps ties and unknowns stable, with unknown amounts after known ones", () => {
    expect(names([
      food("Unknown unit", 20, "serving"), food("First tie", 100, "g"),
      food("Missing amount", NaN, "g"), food("Second tie", 100, "ml"),
      food("Zero", 0, "g"), food("Negative", -1, "g"), food("Infinite", Infinity, "g"),
    ])).toEqual(["First tie", "Second tie", "Unknown unit", "Missing amount", "Zero", "Negative", "Infinite"]);
  });

  it("has the same order without nutrition and does not mutate its input", () => {
    const recipe = honeyBBQ();
    const before = structuredClone(recipe);
    recipe.foods.forEach(Object.freeze);
    Object.freeze(recipe.foods);
    expect(importReveal(importForViewer(recipe, true)).rows).toEqual(importReveal(recipe).rows);
    expect(foodsInDisplayOrder(recipe.foods)).not.toBe(recipe.foods);
    expect(recipe).toEqual(before);
  });

  it("does not reorder a full day or the food descriptions within its meals", () => {
    const r = importReveal(meal([
      food("Salt", 1, "tsp", n(null), "Breakfast"), food("Oats", 200, "g", n(null), "Breakfast"),
      food("Pepper", 1, "tsp", n(null), "Lunch"), food("Chicken", 400, "g", n(null), "Lunch"),
    ]));
    expect(r.rows).toMatchObject([{ type: "meal", name: "Breakfast", detail: "Salt, Oats" }, { type: "meal", name: "Lunch", detail: "Pepper, Chicken" }]);
  });
});

describe("results: long lists", () => {
  const foods = (count: number) => importReveal(meal(Array.from({ length: count }, (_, i) => food(`Food ${i + 1}`, 100, "g", n(100)))));

  it("shows every row when they fit and no line for more", () => {
    expect(revealFit(foods(5), 5 * 60 + 4 * 8)).toEqual({ shown: 5, more: null });
  });

  it("shows as many rows as fit, then how many more, leaving room for that line", () => {
    // 6 rows need 400px; with the line (44px) only 5 fit in 400.
    expect(revealFit(foods(24), 400)).toEqual({ shown: 5, more: "+ 19 more foods" });
    expect(revealFit(foods(24), 444)).toEqual({ shown: 6, more: "+ 18 more foods" });
    expect(revealFit(foods(7), 400).more).toBe("+ 2 more foods");
  });

  it("names what is left by what the rows are, in the singular for one", () => {
    const workout = importReveal({ ...base, exercises: Array.from({ length: 9 }, (_, i) => exercise(`Move ${i + 1}`)) });
    expect(revealRowHeight(workout.rows[0]!)).toBe(68);
    expect(revealFit(workout, 5 * 68 + 4 * 8 + 44)).toEqual({ shown: 5, more: "+ 4 more exercises" });
    expect(revealFit(workout, 8 * 68 + 7 * 8 + 44).more).toBe("+ 1 more exercise");
    const day = { dayNumber: 1, title: "Day", focus: "Legs", exercises: [exercise("Squat")] };
    const split = importReveal({ ...base, exercises: [exercise("Squat")], days: [1, 2, 3, 4].map((dayNumber) => ({ ...day, dayNumber })) });
    expect(revealFit(split, 500)).toEqual({ shown: 2, more: "+ 2 more days" });
    const rotation = { type: "meal" as const, emoji: "🍽️", name: "Meal", detail: "2 foods", value: null, under: null };
    expect(revealFit({ unit: "meal", rows: Array(8).fill(rotation) }, 6 * 68 + 5 * 8 + 44).more).toBe("+ 2 more meals");
  });

  it("always shows at least one row and keeps the counts on the full result", () => {
    const r = foods(24);
    expect(revealFit(r, 10)).toEqual({ shown: 1, more: "+ 23 more foods" });
    expect(r.numbers).toEqual([{ value: 2400, label: "cal" }]);
  });

  it("lands the last row after the stagger, or after one short fade with reduced motion", () => {
    expect(revealLandedAt(1, false)).toBe(850);
    expect(revealLandedAt(6, false)).toBe(350 + 5 * 420 + 500);
    expect(revealLandedAt(6, true)).toBe(200);
  });
});

describe("waiting text and cover", () => {
  it("goes from getting the reel to got it, watching and still watching", () => {
    expect(waitingStep({ startedAt: 0, coverAt: null, now: 500 })).toBe("getting");
    expect(waitingStep({ startedAt: 0, coverAt: 1000, now: 2500 })).toBe("got");
    expect(waitingStep({ startedAt: 0, coverAt: 1000, now: 3000 })).toBe("watching");
    expect(waitingStep({ startedAt: 0, coverAt: 1000, now: 19_999 })).toBe("watching");
    expect(waitingStep({ startedAt: 0, coverAt: 1000, now: 20_000 })).toBe("still");
    expect(WAITING.getting).toEqual({ heading: "Getting the reel", line: "This can take up to a minute" });
    expect(WAITING.slow).toEqual({ heading: "Still getting the reel", line: "Next, we'll find the workout or meal in it" });
    expect(WAITING.got).toEqual({ heading: "Got the reel", line: "Now let's see what's in it" });
    expect(WAITING.watching).toEqual({ heading: "Watching it for you", line: "Finding the workout or meal in it" });
    expect(WAITING.still).toEqual({ heading: "Still watching", line: "Longer reels take a bit more" });
  });

  it("counts the 20 seconds from when the screen opened, not from when the reading starts", () => {
    // The cover took 12 seconds: "Still watching" comes 8 seconds later, 20 after the start.
    expect(waitingStep({ startedAt: 5000, coverAt: 17_000, now: 24_999 })).toBe("watching");
    expect(waitingStep({ startedAt: 5000, coverAt: 17_000, now: 25_000 })).toBe("still");
  });

  it("says still getting the reel from 10 seconds without a cover, until the cover arrives", () => {
    expect(waitingStep({ startedAt: 0, coverAt: null, now: 9999 })).toBe("getting");
    expect(waitingStep({ startedAt: 0, coverAt: null, now: 10_000 })).toBe("slow");
    expect(waitingStep({ startedAt: 0, coverAt: null, now: 22_000 })).toBe("slow");
    expect(waitingStep({ startedAt: 0, coverAt: 22_000, now: 22_500 })).toBe("got");
    expect(waitingStep({ startedAt: 0, coverAt: 22_000, now: 24_000 })).toBe("still");
    // A cover inside the first 10 seconds never shows it.
    expect(waitingStep({ startedAt: 0, coverAt: 9000, now: 10_500 })).toBe("got");
    expect(waitingStep({ startedAt: 0, coverAt: 9000, now: 11_000 })).toBe("watching");
  });

  it("starts the 10 seconds again when the import is tried again", () => {
    // "Try again" 30 seconds in sets a new start: back to getting the reel, then slow 10 seconds later.
    expect(waitingStep({ startedAt: 30_000, coverAt: null, now: 30_500 })).toBe("getting");
    expect(waitingStep({ startedAt: 30_000, coverAt: null, now: 39_999 })).toBe("getting");
    expect(waitingStep({ startedAt: 30_000, coverAt: null, now: 40_000 })).toBe("slow");
    expect(nextWaitingChange({ startedAt: 30_000, coverAt: null, now: 30_500 })).toBe(9500);
  });

  it("gives the cover time to open from the frame before the results, and holds the frame back for a stored reel", () => {
    expect(COVER_OPEN_MS).toBe(800);
    expect(FRAME_DELAY_MS).toBe(400);
    expect(MIN_COVER_MS).toBeGreaterThan(COVER_OPEN_MS);
  });

  it("keeps waiting for the cover, however late, then goes on to still watching", () => {
    expect(waitingStep({ startedAt: 0, coverAt: null, now: 45_000 })).toBe("slow");
    expect(waitingStep({ startedAt: 0, coverAt: 45_000, now: 46_000 })).toBe("got");
    expect(waitingStep({ startedAt: 0, coverAt: 45_000, now: 47_000 })).toBe("still");
  });

  it("knows when the text changes next", () => {
    expect(nextWaitingChange({ startedAt: 0, coverAt: null, now: 0 })).toBe(10_000);
    expect(nextWaitingChange({ startedAt: 0, coverAt: null, now: 4000 })).toBe(6000);
    expect(nextWaitingChange({ startedAt: 0, coverAt: null, now: 10_000 })).toBeNull();
    expect(nextWaitingChange({ startedAt: 0, coverAt: null, now: 30_000 })).toBeNull();
    expect(nextWaitingChange({ startedAt: 0, coverAt: 1000, now: 1500 })).toBe(1500);
    expect(nextWaitingChange({ startedAt: 0, coverAt: 1000, now: 5000 })).toBe(15_000);
    expect(nextWaitingChange({ startedAt: 0, coverAt: 1000, now: 25_000 })).toBeNull();
  });

  it("fills the screen with a portrait cover, shows a wider one at its own shape and a narrow one small", () => {
    expect(coverShape(1080, 1920)).toBe("full");
    expect(coverShape(1080, 1350)).toBe("full");
    expect(coverShape(1080, 1080)).toBe("wide");
    expect(coverShape(1920, 1080)).toBe("wide");
    expect(coverShape(320, 568)).toBe("small");
  });
});

describe("count-up progress", () => {
  it("starts at zero, advances halfway and never goes outside zero to one", () => {
    expect(countUpProgress(500, 1000, 1000)).toBe(0);
    expect(countUpProgress(1000, 1000, 1000)).toBe(0);
    expect(countUpProgress(1500, 1000, 1000)).toBe(0.5);
    expect(countUpProgress(2000, 1000, 1000)).toBe(1);
    expect(countUpProgress(2500, 1000, 1000)).toBe(1);
  });
});

describe("errors on the dark screen", () => {
  const buttons = (code: string, canPaste: boolean) => {
    const v = importErrorView(code, canPaste);
    return [v.main.label, v.main.action, v.secondary?.label ?? null];
  };

  it("offers a different reel where the paste sheet exists, and only Close on the signed-out page", () => {
    expect(buttons("not_found", true)).toEqual(["Try a different reel", "paste", "Close"]);
    expect(buttons("not_found", false)).toEqual(["Close", "close", null]);
  });

  it("offers Try again for a failure, and only Close for a bad link, an unclear reel and the limit", () => {
    for (const code of ["failed", "not_configured", "unreadable", "anything else"]) expect(buttons(code, true)).toEqual(["Try again", "retry", "Close"]);
    for (const code of ["invalid_link", "unclear", "limited"]) {
      expect(buttons(code, true)).toEqual(["Close", "close", null]);
      expect(buttons(code, false)).toEqual(["Close", "close", null]);
    }
  });

  it("keeps the titles and texts, without the limit title's full stop, and picks the icon", () => {
    expect(importErrorView("limited", true)).toMatchObject({ title: "You've imported a lot this hour", body: "Try again in a bit.", icon: "clock" });
    expect(importErrorView("not_found", true)).toMatchObject({ title: "Instagram won't share this reel", body: "This happens when a reel is age-restricted, private or deleted. Try a different reel.", icon: "lock" });
    expect(importErrorView("unclear", true)).toMatchObject({ title: "No workout or meal found", icon: "search" });
    expect(importErrorView("invalid_link", true)).toMatchObject({ title: "That isn't a reel link", icon: "alert" });
    expect(importErrorView("failed", true)).toMatchObject({ title: "Something went wrong", body: "We couldn't finish reading the reel. Try again.", icon: "alert" });
  });
});
