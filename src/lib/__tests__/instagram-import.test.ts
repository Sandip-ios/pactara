import { describe, expect, it } from "vitest";
import {
  findInstagramLink, foundSoFar, importDose, importForViewer, importFoodSections, importSetCount, importSummaryLine, importTotals, importWorkoutStats,
  importedMealFood, isShortcode, matchExercise, parseInstagramUrl, revealRows, shapeImportResult, shortReelUrl, showImportNutrition, hasSections, creatorCredit,
} from "../instagram-import";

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
