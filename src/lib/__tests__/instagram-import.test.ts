import { describe, expect, it } from "vitest";
import {
  findInstagramLink, foundSoFar, importDose, importForViewer, importFoodSections, importSetCount, importSummaryLine, importTotals, importWorkoutStats,
  importedMealFood, isShortcode, matchExercise, parseInstagramUrl, revealRows, shapeImportResult, shortReelUrl, showImportNutrition, hasSections, creatorCredit,
  IMPORT_RESULT_VERSION, importFoodAmount, importFoodGrams, pickLookupFood, sectionEmoji, withLookupNutrition, type ImportFood,
} from "../instagram-import";
import type { Food } from "../meals";

describe("Instagram link validation and shortcode parsing", () => {
  it("accepts reel, reels and post links and strips query params", () => {
    expect(parseInstagramUrl("https://www.instagram.com/reel/Dg_cYhMx55z/?igsh=abc123&utm_source=x")).toEqual({ shortcode: "Dg_cYhMx55z", url: "https://www.instagram.com/reel/Dg_cYhMx55z/" });
    expect(parseInstagramUrl("https://instagram.com/reels/Dg_cYhMx55z")).toEqual({ shortcode: "Dg_cYhMx55z", url: "https://www.instagram.com/reel/Dg_cYhMx55z/" });
    expect(parseInstagramUrl("instagram.com/p/C8abcDEF-12/#top")).toEqual({ shortcode: "C8abcDEF-12", url: "https://www.instagram.com/p/C8abcDEF-12/" });
    expect(parseInstagramUrl("https://www.instagram.com/some.coach/reel/Dg_cYhMx55z/")?.shortcode).toBe("Dg_cYhMx55z");
  });

  it("refuses anything that is not an Instagram reel or post link", () => {
    for (const bad of ["", "hello", "https://www.instagram.com/some.coach/", "https://www.instagram.com/stories/a/123456/", "https://evil.com/reel/Dg_cYhMx55z/", "https://instagram.com.evil.com/reel/Dg_cYhMx55z/", "https://www.instagram.com/reel/ab/", "https://www.instagram.com/reel/Dg_cYhMx55z/extra/", "javascript:alert(1)", null, 42]) {
      expect(parseInstagramUrl(bad)).toBeNull();
    }
    expect(isShortcode("Dg_cYhMx55z")).toBe(true);
    expect(isShortcode("a b")).toBe(false);
  });

  it("finds the link inside copied text and shortens it for the card", () => {
    const link = findInstagramLink("Try this! https://www.instagram.com/reel/Dg_cYhMx55z/?igsh=1, so good");
    expect(link?.shortcode).toBe("Dg_cYhMx55z");
    expect(shortReelUrl(link!)).toBe("instagram.com/reel/Dg_cYhMx55z");
    expect(findInstagramLink("no link here")).toBeNull();
  });
});

const day = {
  kind: "meal", title: "Lean & muscle day", complete: true, missing: "",
  foods: [
    { name: "Oats", amount: 80, unit: "g", grams: 80, section: "breakfast", calories: 300, protein: 10, carbs: 54, fat: 5 },
    { name: "Whey", amount: 1, unit: "scoop", grams: 30, section: "breakfast", calories: 120, protein: 24, carbs: 3, fat: 1 },
    { name: "Chicken breast", amount: 200, unit: "g", grams: 200, section: "Lunch", calories: 330, protein: 62, carbs: 0, fat: 7 },
    { name: "Mystery sauce", amount: 1, unit: "blob", grams: null, section: "Lunch", calories: null, protein: null, carbs: null, fat: null },
  ],
};
const workout = {
  kind: "workout", title: "Wide back builder", complete: false, missing: "Last two exercises are only on screen", muscles: ["Back", "Arms"],
  exercises: [{ name: "Lat pulldowns", sets: 4, reps: "10-12" }, { name: "DB Row", sets: 3, reps: "10 each" }, { name: "", sets: 3, reps: "8" }, { name: "Face pull", sets: 99, reps: 15 }],
};

describe("result shaping", () => {
  it("groups a full day into sections with per-section calories and totals", () => {
    const r = shapeImportResult(day);
    expect(r.kind).toBe("meal");
    expect(r.exercises).toEqual([]);
    const groups = importFoodSections(r.foods);
    expect(hasSections(groups)).toBe(true);
    expect(groups.map((g) => [g.section, g.foods.length, g.calories])).toEqual([["Breakfast", 2, 420], ["Lunch", 2, 330]]);
    expect(importTotals(r.foods)).toEqual({ calories: 750, protein: 96, carbs: 57, fat: 13 });
    expect(r.foods[3]?.unit).toBe("serving");
    expect(importSummaryLine(r)).toBe("Full day · 750 cal · 96 g protein");
    expect(revealRows(r).map((row) => row.type === "section" && row.title)).toEqual(["Breakfast", "Lunch"]);
    expect(foundSoFar(r, 1)).toBe("Found 2 foods so far");
  });

  it("counts sets, drops nameless exercises and clamps silly set numbers", () => {
    const r = shapeImportResult(workout);
    expect(r.kind).toBe("workout");
    expect(r.complete).toBe(false);
    expect(r.exercises.map((e) => e.name)).toEqual(["Lat pulldowns", "DB Row", "Face pull"]);
    expect(importDose(r.exercises[0]!)).toBe("4 sets × 10–12");
    const sets = importSetCount(r.exercises);
    expect(sets).toBe(4 + 3 + r.exercises[2]!.sets);
    expect(r.exercises[2]!.sets).toBeLessThan(99);
    expect(importWorkoutStats(r.exercises)).toMatchObject({ exercises: 3, sets });
    expect(importSummaryLine(r)).toBe(`3 exercises · ${sets} sets`);
  });

  it("is unclear when the kind has nothing behind it or the answer is junk", () => {
    expect(shapeImportResult({ kind: "workout", exercises: [] }).kind).toBe("unclear");
    expect(shapeImportResult({ kind: "meal", foods: [{ name: "" }] }).kind).toBe("unclear");
    expect(shapeImportResult("nope")).toMatchObject({ kind: "unclear", complete: false, foods: [], exercises: [] });
  });
});

describe("exercise matching", () => {
  const library = [
    { id: "1", name: "Lat Pulldown" }, { id: "2", name: "Dumbbell Row" }, { id: "3", name: "Cable Crunch" },
    { id: "4", name: "Seated Cable Row" }, { id: "5", name: "Romanian Deadlift" }, { id: "6", name: "Push-Up" },
  ];
  it("matches plurals, shorthand and spelling variants to the library name", () => {
    expect(matchExercise("Lat pulldowns", library)?.id).toBe("1");
    expect(matchExercise("DB rows", library)?.id).toBe("2");
    expect(matchExercise("RDL", library)?.id).toBe("5");
    expect(matchExercise("Pushups", library)?.id).toBe("6");
  });
  it("leaves an exercise unmatched rather than picking a different movement", () => {
    expect(matchExercise("Cable row", library)?.id).not.toBe("3");
    expect(matchExercise("Zercher carry", library)).toBeNull();
    expect(matchExercise("", library)).toBeNull();
  });
});

describe("under 18: no calorie or macro numbers", () => {
  it("strips every number and hides the stat tiles and section calories", () => {
    const adult = shapeImportResult(day);
    expect(showImportNutrition(adult)).toBe(true);
    const teen = importForViewer(adult, true);
    expect(teen.foods.every((f) => Object.values(f.nutrition).every((v) => v === null))).toBe(true);
    expect(showImportNutrition(teen)).toBe(false);
    expect(importFoodSections(teen.foods).every((g) => g.calories === null)).toBe(true);
    expect(importSummaryLine(teen)).toBe("Full day");
    expect(importForViewer(adult, false)).toBe(adult);
  });
  it("saves a teen's imported food without numbers, and an adult's per 100 g", () => {
    const food = shapeImportResult(day).foods[0]!;
    const ids = { key: "k", foodId: "own:1" };
    expect(importedMealFood(food, ids, true).per100).toEqual({ calories: null, protein: null, carbs: null, fat: null });
    const saved = importedMealFood(food, ids, false);
    expect(saved.per100.calories).toBe(375);
    expect(saved.food).toMatchObject({ name: "Oats", amount: 80, unit: "g", grams: 80, section: "Breakfast" });
  });
});

describe("creator credit", () => {
  it("keeps only a real Instagram username", () => {
    expect(creatorCredit("some.coach")).toBe("@some.coach");
    expect(creatorCredit("@@some.coach")).toBe("@some.coach");
    expect(creatorCredit("bad name!")).toBeNull();
    expect(creatorCredit(null)).toBeNull();
  });
});

describe("nutrition from the food database", () => {
  const food = (id: string, name: string, calories: number | null, protein: number, portions: Food["portions"] = []): Food => ({ id, name, portions, nutrition: { calories, protein, carbs: 0, fat: 0 }, yours: false });
  const chicken = food("usda:1", "Chicken breast, cooked, grilled", 151, 30.54);
  const item = (over: Partial<ImportFood>): ImportFood => ({ name: "Chicken", amount: 6, unit: "oz", grams: null, nutrition: { calories: null, protein: null, carbs: null, fat: null }, ...over });

  it("takes the first generic result with calories that is the same food", () => {
    const list = [food("usda:9", "Chicken breast tenders · Some Brand", 250, 15), food("usda:8", "Chicken breast, raw", null, 22), chicken, food("usda:2", "Chicken breast, cooked, roasted", 165, 31)];
    expect(pickLookupFood("chicken breast", list)?.id).toBe("usda:1");
    expect(pickLookupFood("black coffee", [food("usda:7", "Black coffee · Cold Brew Co", 0, 0)])).toBeNull();
    expect(pickLookupFood("white rice", [chicken])).toBeNull();
  });

  it("works out the weight in code: grams and ounces, then the food's own portion, then the reel, then a rough weight", () => {
    expect(importFoodGrams({ amount: 200, unit: "g", grams: 150 })).toBe(200);
    expect(importFoodGrams({ amount: 6, unit: "oz", grams: null })).toBe(170.1);
    expect(importFoodGrams({ amount: 0.5, unit: "cup", grams: 90 }, [{ unit: "g", grams: 1 }, { unit: "cup, chopped", grams: 140 }])).toBe(70);
    expect(importFoodGrams({ amount: 2, unit: "tbsp", grams: null }, [{ unit: "tablespoon", grams: 16 }])).toBe(32);
    expect(importFoodGrams({ amount: 1, unit: "piece", grams: 120 }, [{ unit: "cup", grams: 140 }])).toBe(120);
    expect(importFoodGrams({ amount: 0.5, unit: "cup", grams: null })).toBe(120);
    expect(importFoodGrams({ amount: 1, unit: "scoop", grams: null })).toBe(30);
    expect(importFoodGrams({ amount: 1, unit: "serving", grams: null })).toBeNull();
  });

  it("computes the numbers from the weight and ignores whatever the model guessed", () => {
    const guessed = item({ nutrition: { calories: 999, protein: 99, carbs: 9, fat: 9 }, estimated: true });
    const out = withLookupNutrition(guessed, chicken);
    expect(out).toMatchObject({ grams: 170.1, nutrition: { calories: 256.9, protein: 51.9, carbs: 0, fat: 0 } });
    expect(out && "estimated" in out).toBe(false);
    expect(withLookupNutrition(item({ amount: 1, unit: "serving" }), chicken)).toBeNull();
  });

  it("gives the same totals every time for the same foods and amounts", () => {
    const reel = () => [item({}), item({ name: "Chicken, again", amount: 200, unit: "g" })].map((f) => withLookupNutrition(f, chicken)!);
    expect(importTotals(reel())).toEqual(importTotals(reel()));
    expect(importTotals(reel())).toEqual({ calories: 559, protein: 113, carbs: 0, fat: 0 });
  });

  it("reads only name, amount and unit from the model: foods arrive without numbers and keep their lookup name", () => {
    const r = shapeImportResult({ kind: "meal", title: "Lunch", complete: true, missing: "", foods: [{ name: "96/4 ground beef", lookup: "ground beef 95% lean", amount: 6, unit: "oz", grams: null, section: "Meal 4" }] });
    expect(r.foods[0]).toMatchObject({ lookup: "ground beef 95% lean", grams: null, nutrition: { calories: null, protein: null, carbs: null, fat: null } });
    expect(r.version).toBeUndefined();
    expect(IMPORT_RESULT_VERSION).toBe(2);
  });
});

describe("amount and section wording", () => {
  it("shows household amounts as fractions and weights as numbers", () => {
    expect(importFoodAmount({ amount: 0.5, unit: "cup" })).toBe("½ cup");
    expect(importFoodAmount({ amount: 1.5, unit: "cup" })).toBe("1½ cups");
    expect(importFoodAmount({ amount: 0.25, unit: "tsp" })).toBe("¼ tsp");
    expect(importFoodAmount({ amount: 0.33, unit: "cup" })).toBe("⅓ cup");
    expect(importFoodAmount({ amount: 2, unit: "scoop" })).toBe("2 scoops");
    expect(importFoodAmount({ amount: 1, unit: "slice" })).toBe("1 slice");
    expect(importFoodAmount({ amount: 6, unit: "oz" })).toBe("6 oz");
    expect(importFoodAmount({ amount: 62.5, unit: "g" })).toBe("62.5 g");
  });

  it("gives numbered meals an emoji by their place in the day, and named ones their own", () => {
    expect(["Meal 1", "Meal 2", "meal 3", "MEAL 4", "Meal 5", "Meal 6"].map(sectionEmoji)).toEqual(["🍳", "🥗", "🍎", "🍽️", "🥛", "🍴"]);
    expect(sectionEmoji("Breakfast")).toBe("🍳");
    expect(sectionEmoji("Dinner")).toBe("🍽️");
    expect(sectionEmoji("Something else")).toBe("🍴");
    expect(sectionEmoji(null)).toBe("🍴");
  });
});
