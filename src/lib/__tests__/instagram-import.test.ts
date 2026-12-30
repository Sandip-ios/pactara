import { describe, expect, it } from "vitest";
import {
  findInstagramLink, importDose, importForViewer, importFoodSections, importSetCount, importSummaryLine, importTotals, importWorkoutStats,
  importedMealFood, isShortcode, matchExercise, parseInstagramUrl, revealRows, shapeImportResult, shortReelUrl, showImportNutrition, hasSections, creatorCredit,
  dayLabel, dayTitle, importDayLine, importKicker, isMultiDay, mapImportExercises, retitleDays, savedFromInstagram, workoutsToSave,
  hasEstimatedAmounts, ideaChips, ideaEmoji, ideaFoodsLine, isMealIdeas, mealsToSave, needsHelpCopy,
  IMPORT_RESULT_VERSION, importFoodAmount, type LibraryExercise, importFoodGrams, pickLookupFood, sectionEmoji, withLookupNutrition, type ImportFood,
} from "../instagram-import";
import liveLibrary from "./fixtures/exercise-library.json";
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
    expect(matchExercise("Cable row", library)?.id).toBe("4");
    expect(matchExercise("Cable crunches", library)?.id).toBe("3");
    expect(matchExercise("Zercher carry", library)).toBeNull();
    expect(matchExercise("", library)).toBeNull();
  });
});

describe("a workout reel split into days", () => {
  const ex = (day: number, name: string, sets = 3) => ({ day, name, equipment: "", sets, reps: "6-10", notes: "" });
  const raw = {
    kind: "workout", title: "Optimal leg routine", complete: true, missing: "", muscles: ["Legs", "Glutes"],
    days: [{ number: 1, focus: "Quads" }, { number: 2, focus: "Hamstrings & Glutes" }],
    exercises: [ex(1, "Hack Squat"), ex(2, "Romanian Deadlift"), ex(1, "Leg Extension"), ex(1, "Walking Lunge"), ex(2, "Seated Leg Curl", 4)],
  };
  const r = shapeImportResult(raw);

  it("keeps the days apart, in order, each with its focus and title", () => {
    expect(isMultiDay(r)).toBe(true);
    expect(r.days?.map((d) => [d.dayNumber, d.title, d.focus, d.exercises.map((e) => e.name)])).toEqual([
      [1, "Optimal leg routine: Day 1", "Quads", ["Hack Squat", "Leg Extension", "Walking Lunge"]],
      [2, "Optimal leg routine: Day 2", "Hamstrings & Glutes", ["Romanian Deadlift", "Seated Leg Curl"]],
    ]);
    // The flat list is every day one after the other.
    expect(r.exercises.map((e) => e.name)).toEqual(["Hack Squat", "Leg Extension", "Walking Lunge", "Romanian Deadlift", "Seated Leg Curl"]);
    expect(r.exercises[0]).not.toHaveProperty("day");
  });

  it("numbers days 1, 2, 3 whatever the reel called them, and a missing focus stays empty", () => {
    const ab = shapeImportResult({ kind: "workout", title: "Upper lower", days: [{ number: 3, focus: "Upper" }], exercises: [ex(5, "Squat"), ex(3, "Bench Press")] });
    expect(ab.days?.map((d) => [d.dayNumber, d.focus, d.exercises[0]?.name])).toEqual([[1, "Upper", "Bench Press"], [2, "", "Squat"]]);
    expect(dayLabel(ab.days![0]!)).toBe("Day 1 · Upper");
    expect(dayLabel(ab.days![1]!)).toBe("Day 2");
  });

  it("leaves a one-day reel exactly as before", () => {
    for (const one of [
      shapeImportResult({ ...raw, days: [], exercises: raw.exercises.map((e) => ({ ...e, day: 1 })) }),
      shapeImportResult({ kind: "workout", title: "Legs", days: [{ number: 1, focus: "Quads" }], exercises: [{ name: "Hack Squat", sets: 3, reps: "10" }] }),
    ]) {
      expect(one.days).toBeUndefined();
      expect(isMultiDay(one)).toBe(false);
      expect(importKicker(one)).toBe("WORKOUT");
      expect(workoutsToSave(one)).toEqual([{ day: null, name: one.title, exercises: one.exercises }]);
      expect(revealRows(one).every((row) => row.type === "exercise")).toBe(true);
    }
    expect(savedFromInstagram("workout")).toMatchObject({ toast: "Workout saved from Instagram", button: "Save workout" });
    expect(shapeImportResult({ kind: "meal", days: [{ number: 1, focus: "x" }], foods: [{ name: "Oats", amount: 1, unit: "cup" }] }).days).toBeUndefined();
  });

  it("titles each day '<routine title>: Day N' and keeps the name within a workout name", () => {
    expect(dayTitle("Optimal legs", 1)).toBe("Optimal legs: Day 1");
    const long = dayTitle("A".repeat(80), 2);
    expect(long).toHaveLength(60);
    expect(long.endsWith(": Day 2")).toBe(true);
    expect(dayTitle("", 3)).toBe("Imported workout: Day 3");
    expect(retitleDays(r, "Optimal legs").days?.map((d) => d.title)).toEqual(["Optimal legs: Day 1", "Optimal legs: Day 2"]);
  });

  it("saves one workout per day in day order", () => {
    expect(workoutsToSave(r).map((w) => [w.day, w.name, w.exercises.length])).toEqual([[1, "Optimal leg routine: Day 1", 3], [2, "Optimal leg routine: Day 2", 2]]);
    expect(workoutsToSave(shapeImportResult({ kind: "meal", foods: [{ name: "Oats" }] }))).toEqual([]);
  });

  it("words the review, progress and save for several workouts", () => {
    expect(importKicker(r)).toBe("2 WORKOUTS · 2 DAYS");
    expect(importDayLine(r.days![0]!)).toMatch(/^3 exercises · 9 sets · ~\d+ min$/);
    expect(importSummaryLine(r)).toBe("2 workouts · 5 exercises");
    expect(revealRows(r).map((row) => row.type === "day" && [row.title, row.subtitle])).toEqual([
      ["Day 1 · Quads", "Hack Squat, Leg Extension, Walking Lunge"],
      ["Day 2 · Hamstrings & Glutes", "Romanian Deadlift, Seated Leg Curl"],
    ]);
    expect(savedFromInstagram("workout", 2)).toEqual({ toast: "2 workouts saved from Instagram", tab: "workouts", button: "Save 2 workouts", note: "Saved to Workouts on your profile as 2 workouts." });
    expect(savedFromInstagram("meal").toast).toBe("Meal saved from Instagram");
  });

  it("matches every day against the library and keeps the flat list in step", () => {
    const matched = mapImportExercises(r, (e) => ({ ...e, exerciseId: matchExercise(e.name, liveLibrary as LibraryExercise[])?.id ?? null }));
    expect(matched.days?.flatMap((d) => d.exercises)).toEqual(matched.exercises);
    expect(matched.exercises.every((e) => e.exerciseId)).toBe(true);
  });

  it("keeps the under-18 rule: a workout has no nutrition to hide and comes through unchanged", () => {
    expect(importForViewer(r, true)).toEqual(r);
  });
});

describe("exercise matching against the real library", () => {
  // A copy of the live library's names, equipment and main muscles.
  const live = liveLibrary as LibraryExercise[];
  const to = (name: string, equipment?: string) => matchExercise(name, live, { equipment, muscles: ["Shoulders"] })?.name ?? null;

  it("maps the shoulder reel to the same equipment and the same movement", () => {
    expect(to("Machine Lateral Raise")).toBe("Plate-Loaded Lateral Raise");
    expect(to("Dumbbell Front Raise")).toBe("Dumbbell Front Raise");
    expect(to("Dumbbell Rear Delt Fly")).toBe("Rear Delt Fly");
    expect(to("Smith Machine Military Press")).toBe("Smith Machine Shoulder Press");
    expect(to("Single Arm Cable Lateral Raise")).toBe("Cable Lateral Raise");
  });

  it("never crosses equipment, and leaves it unmatched when the library lacks that version", () => {
    const noMachine = live.filter((e) => !/plate-loaded/i.test(e.name));
    expect(matchExercise("Machine Lateral Raise", noMachine)).toBeNull();
    expect(to("Barbell Bench Press")).toBe("Barbell Bench Press");
    expect(to("Dumbbell Bench Press")).toBe("Dumbbell Bench Press");
    expect(to("DB bench")).toBe("Dumbbell Bench Press");
    expect(to("Smith Machine Bench Press")).toBe("Smith Machine Bench Press");
    expect(to("Kettlebell Bench Press")).toBeNull();
    expect(to("Machine Row")).toBeNull();
    expect(to("Cable Lateral Raise")).toBe("Cable Lateral Raise");
    expect(to("Cable Shoulder Press")).toBeNull();
  });

  it("treats synonyms as one movement and keeps different presses apart", () => {
    expect(to("Barbell Military Press")).toBe("Barbell Overhead Press");
    expect(to("Dumbbell Overhead Press")).toBe("Dumbbell Shoulder Press");
    expect(to("Smith Machine Overhead Press")).toBe("Smith Machine Shoulder Press");
    expect(to("Smith Machine Incline Press")).toBe("Smith Machine Incline Bench Press");
    expect(to("Reverse Pec Deck")).toBe("Machine Reverse Fly");
    expect(to("Cable Rear Delt Fly")).toBe("Cable Reverse Fly");
    expect(to("RDL")).toBe("Romanian Deadlift");
    expect(to("Dumbbell RDLs")).toBe("Dumbbell Romanian Deadlift");
    expect(to("Smith RDL")).toBe("Smith Machine Romanian Deadlift");
    expect(to("Single Leg RDL")).toBe("Single Leg Romanian Deadlift");
    expect(to("Barbell Bicep Curls")).toBe("Barbell Curl");
    expect(to("Incline Dumbbell Bench Press")).toBe("Incline Dumbbell Press");
  });

  it("keeps lat pulldown variants apart", () => {
    expect(to("Lat Pulldowns")).toBe("Lat Pulldown");
    expect(to("Cable Lat Pulldown")).toBe("Lat Pulldown");
    expect(to("Machine Lat Pulldown")).toBe("Lat Pulldown");
    expect(to("Wide Grip Lat Pulldown")).toBe("Lat Pulldown");
    expect(to("Close-Grip Lat Pulldown")).toBe("Close Grip Lat Pulldown");
    expect(to("Underhand Lat Pulldown")).toBe("Reverse Grip Lat Pulldown");
    expect(to("Single Arm Lat Pulldown")).toBe("One-Arm Lat Pulldown");
    expect(to("Straight Arm Pulldown")).toBe("Straight-Arm Pulldown");
    expect(to("Neutral Grip Lat Pulldown")).toBeNull();
  });

  it("goes by the equipment seen in the video when the name leaves it out, and does not guess without it", () => {
    expect(to("Lateral Raises")).toBeNull();
    expect(to("Lateral Raises", "dumbbell")).toBe("Dumbbell Lateral Raise");
    expect(to("Lateral Raises", "machine")).toBe("Plate-Loaded Lateral Raise");
    expect(to("Shoulder Press", "smith machine")).toBe("Smith Machine Shoulder Press");
    expect(to("Romanian Deadlift", "dumbbell")).toBe("Dumbbell Romanian Deadlift");
    expect(to("Lat Pulldown", "machine")).toBe("Lat Pulldown");
    // The name wins over what was seen.
    expect(to("Cable Lateral Raise", "dumbbell")).toBe("Cable Lateral Raise");
    expect(to("Bench Press")).toBe("Barbell Bench Press");
    expect(to("Bench Press", "dumbbell")).toBe("Dumbbell Bench Press");
    expect(to("Dips")).toBeNull();
    expect(to("Pull ups")).toBe("Pull-Up");
  });

  it("only ever returns the same equipment as the reel names", () => {
    const named = ["Machine", "Cable", "Smith Machine", "Barbell", "Dumbbell", "Kettlebell"];
    const moves = ["Lateral Raise", "Shoulder Press", "Bench Press", "Row", "Curl", "Squat", "Romanian Deadlift", "Front Raise", "Reverse Fly", "Calf Raise"];
    for (const gear of named) {
      for (const move of moves) {
        const hit = matchExercise(`${gear} ${move}`, live);
        if (!hit) continue;
        const isSmith = /smith/i.test(hit.name);
        const kind = isSmith ? "smith machine" : /plate-loaded/i.test(hit.name) ? "machine" : /ez-bar/i.test(hit.name) ? "barbell" : hit.equipment;
        expect(`${gear} ${move} → ${kind}`).toBe(`${gear} ${move} → ${gear.toLowerCase()}`);
      }
    }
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
    expect(IMPORT_RESULT_VERSION).toBe(8);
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

const idea = (title: string, foods: Record<string, unknown>[], emoji = "") => ({ title, emoji, foods });
const food = (name: string, amount: number, unit: string, grams: number | null, estimated: boolean, numbers: Record<string, number> = {}) => ({ name, lookup: name.toLowerCase(), amount, unit, grams, estimated, ...numbers });
const rotation = {
  kind: "meal", title: "Healthy food rotation", complete: true, missing: "", foods: [],
  mealIdeas: [
    idea("Steak & veggies", [
      food("Sirloin steak", 200, "g", 200, true, { calories: 400, protein: 46, carbs: 0, fat: 22 }),
      food("Roast potatoes", 150, "g", 150, true, { calories: 140, protein: 3, carbs: 30, fat: 1 }),
      food("Asparagus", 6, "piece", 96, true, { calories: 20, protein: 3, carbs: 4, fat: 0 }),
    ], "🥩"),
    idea("Wild salmon tacos", [food("Wild salmon", 150, "g", 150, false, { calories: 280, protein: 30, carbs: 0, fat: 17 }), food("Corn tortillas", 2, "piece", 52, false, { calories: 110, protein: 3, carbs: 22, fat: 1 })]),
    idea("Nothing on the plate", []),
    idea("", [food("Egg whites", 1, "cup", 243, true), food("Kiwi", 1, "piece", 70, false)], "not an emoji"),
  ],
};

describe("a meal reel: one meal, a full day, or meal ideas", () => {
  it("keeps a single meal as one meal", () => {
    const r = shapeImportResult({ kind: "meal", title: "Protein oats", foods: [{ name: "Oats", amount: 80, unit: "g", grams: 80, section: "" }], mealIdeas: [] });
    expect(r.kind).toBe("meal");
    expect(isMealIdeas(r)).toBe(false);
    expect(r.mealIdeas).toBeUndefined();
    expect(importKicker(r)).toBe("MEAL");
    expect(mealsToSave(r)).toEqual([{ idea: null, name: "Protein oats", foods: r.foods }]);
    expect(savedFromInstagram("meal").button).toBe("Save meal");
  });

  it("keeps a full day of eating as ONE meal with sections, even when the reading also lists ideas", () => {
    const r = shapeImportResult({ ...day, mealIdeas: [] });
    expect(isMealIdeas(r)).toBe(false);
    expect(importFoodSections(r.foods).map((g) => g.section)).toEqual(["Breakfast", "Lunch"]);
    expect(mealsToSave(r)).toHaveLength(1);
    const both = shapeImportResult({ ...day, mealIdeas: rotation.mealIdeas });
    expect(isMealIdeas(both)).toBe(false);
    expect(both.foods).toHaveLength(4);
    expect(importSummaryLine(both)).toBe("Full day · 750 cal · 96 g protein");
  });

  it("turns several separate meals into meal ideas, in order, dropping empty ones", () => {
    const r = shapeImportResult(rotation);
    expect(r.kind).toBe("meal");
    expect(isMealIdeas(r)).toBe(true);
    expect(r.foods).toEqual([]);
    expect(r.mealIdeas?.map((i) => [i.ideaNumber, i.title, i.emoji, i.foods.length])).toEqual([[1, "Steak & veggies", "🥩", 3], [2, "Wild salmon tacos", "🌮", 2], [3, "Meal 3", "🍳", 2]]);
    expect(importKicker(r)).toBe("3 MEALS · MEAL IDEAS");
    expect(importSummaryLine(r)).toBe("3 meal ideas");
    expect(revealRows(r)).toEqual([
      { type: "section", emoji: "🥩", title: "Steak & veggies", subtitle: "Sirloin steak, Roast potatoes, Asparagus" },
      { type: "section", emoji: "🌮", title: "Wild salmon tacos", subtitle: "Wild salmon, Corn tortillas" },
      { type: "section", emoji: "🍳", title: "Meal 3", subtitle: "Egg whites, Kiwi" },
    ]);
    expect(needsHelpCopy({ ...r, missing: "The last plate is cut off" }).subtitle).toBe("We found 3 meals. The last plate is cut off.");
  });

  it("treats a lone idea as one meal and nothing but empty ideas as unclear", () => {
    const one = shapeImportResult({ kind: "meal", title: "Steak night", foods: [], mealIdeas: [rotation.mealIdeas[0]] });
    expect(isMealIdeas(one)).toBe(false);
    expect(one.foods.map((f) => f.name)).toEqual(["Sirloin steak", "Roast potatoes", "Asparagus"]);
    expect(one.foods.every((f) => !("estimated" in f))).toBe(true);
    expect(shapeImportResult({ kind: "meal", foods: [], mealIdeas: [idea("Empty", [])] }).kind).toBe("unclear");
  });

  it("marks only the amounts the reel did not show, and words them with '~'", () => {
    const r = shapeImportResult(rotation);
    const [steak, tacos, eggs] = r.mealIdeas!;
    expect(steak!.foods.map((f) => f.estimated)).toEqual([true, true, true]);
    expect(tacos!.foods.map((f) => f.estimated)).toEqual([false, false]);
    expect(eggs!.foods.map((f) => f.estimated)).toEqual([true, false]);
    expect(hasEstimatedAmounts(r)).toBe(true);
    expect(ideaFoodsLine(steak!)).toBe("Sirloin steak ~200 g · roast potatoes ~150 g · asparagus ~6 pieces");
    expect(ideaFoodsLine(tacos!)).toBe("Wild salmon 150 g · corn tortillas 2 pieces");
    expect(ideaChips(steak!)).toEqual({ calories: "~560 cal", protein: "~52 g protein" });
    expect(ideaChips(tacos!)).toEqual({ calories: "390 cal", protein: "33 g protein" });
    const shown = shapeImportResult({ ...rotation, mealIdeas: [rotation.mealIdeas[1], rotation.mealIdeas[1]] });
    expect(hasEstimatedAmounts(shown)).toBe(false);
    expect(hasEstimatedAmounts(shapeImportResult(day))).toBe(false);
  });

  it("saves one normal meal per idea in order, with the amounts and without the estimate marks", () => {
    const plan = mealsToSave(shapeImportResult(rotation));
    expect(plan.map((m) => [m.idea, m.name, m.foods.length])).toEqual([[1, "Steak & veggies", 3], [2, "Wild salmon tacos", 2], [3, "Meal 3", 2]]);
    expect(plan.flatMap((m) => m.foods).every((f) => !("estimated" in f) && !("estimatedNumbers" in f))).toBe(true);
    const saved = importedMealFood(plan[0]!.foods[0]!, { key: "k", foodId: "own:1" }, false);
    expect(saved.food).toMatchObject({ name: "Sirloin steak", amount: 200, unit: "g", grams: 200 });
    expect(saved.per100.calories).toBe(200);
    expect(savedFromInstagram("meal", 5)).toEqual({ toast: "5 meals saved from Instagram", tab: "meals", button: "Save 5 meals", note: "Saved to Meals on your profile as 5 meals." });
  });

  it("keeps the under-18 rule: no calorie or protein chips, the list stays", () => {
    const adult = shapeImportResult(rotation);
    expect(showImportNutrition(adult)).toBe(true);
    const teen = importForViewer(adult, true);
    expect(teen.mealIdeas?.map((i) => ideaChips(i))).toEqual(Array(3).fill({ calories: null, protein: null }));
    expect(showImportNutrition(teen)).toBe(false);
    expect(ideaFoodsLine(teen.mealIdeas![0]!)).toBe(ideaFoodsLine(adult.mealIdeas![0]!));
    expect(hasEstimatedAmounts(teen)).toBe(true);
  });

  it("picks a fitting emoji from the title, then the foods", () => {
    expect(ideaEmoji("Wild salmon tacos")).toBe("🌮");
    expect(ideaEmoji("Slow cooked beef & veggies")).toBe("🍲");
    expect(ideaEmoji("Meal 4", [{ name: "Beef mince" }, { name: "Rice" }])).toBe("🍚");
    expect(ideaEmoji("Something else")).toBe("🍽️");
  });
});

describe("our own six exercises", () => {
  const names = ["Side-to-Side Hops", "Standing Toe Touch Kicks", "Butt Kicks", "Toe Touch to Knee Drive", "Squat to Overhead Reach", "Seated Knee Tuck"];
  const own = names.map((name) => ({ id: `pactara-${name}`, name, equipment: "bodyweight", primary_muscles: [] }) as unknown as LibraryExercise);
  const withOwn = [...(liveLibrary as LibraryExercise[]), ...own];
  const to = (name: string) => matchExercise(name, withOwn, { equipment: "bodyweight" })?.name ?? null;

  it.each(names)("%s matches its own entry", (name) => {
    expect(matchExercise(name, withOwn, { equipment: "bodyweight" })?.id).toBe(`pactara-${name}`);
  });
  it("matches Butt Kick to Butt Kicks", () => expect(to("Butt Kick")).toBe("Butt Kicks"));
  it.each(["Pogo Hops", "Torso Twists", "Squat Jack"])("%s matches none of the six", (name) => {
    expect(names).not.toContain(to(name));
  });
});
