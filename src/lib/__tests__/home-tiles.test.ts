import { describe, expect, it } from "vitest";
import { ENTRY_TILE, mealTile, mealTileData, mealTileLine, planWorkoutTile, restLeftLine, splitWorkoutTile, tilesLayout, type MealTileData } from "../home-tiles";
import type { MealPlanContent } from "../meal-plans/types";
import type { SavedSplit } from "../training-split";

const MON = "2026-12-28";
const split: SavedSplit = { split: "ul", days: [0, 1, 3, 4], startsOn: MON, position: 0, lastDoneOn: null };

describe("which tiles show", () => {
  it("two side by side, one alone full width, the entry tile only with neither", () => {
    expect(tilesLayout({ workout: true, meal: true })).toEqual({ tiles: ["workout", "meal"], full: false, height: 288 });
    expect(tilesLayout({ workout: true, meal: false })).toEqual({ tiles: ["workout"], full: true, height: 252 });
    expect(tilesLayout({ workout: false, meal: true })).toEqual({ tiles: ["meal"], full: true, height: 252 });
    expect(tilesLayout({ workout: false, meal: false })).toEqual({ tiles: ["entry"], full: true, height: 252 });
    expect(ENTRY_TILE).toMatchObject({ eyebrow: "New", title: "Plan your workouts and meals", button: "Let's go" });
  });
});

describe("workout tile", () => {
  it("training day", () => {
    const t = splitWorkoutTile({ split, today: MON, moves: 9, minutes: 60 })!;
    expect(t).toMatchObject({ state: "start", eyebrow: "Today's workout", title: "Upper", button: { label: "Start", tone: "purple", action: "start" }, tap: "viewer", done: false });
    expect(t.lines.at(-1)).toBe("9\u00A0moves · 60\u00A0min");
    expect(t.lines[0]).toMatch(/^With (abs and calves|abs|calves)$/);
    expect(t.photo).toEqual({ name: "upper", position: "16% 0" });
  });
  it("in progress", () => {
    expect(splitWorkoutTile({ split, today: MON, live: { elapsedMinutes: 12 } })).toMatchObject({ state: "in-progress", lines: ["In\u00A0progress · 12\u00A0min"], button: { label: "Resume", action: "resume" } });
  });
  it("done after finishing in the logger or checking in", () => {
    const finished = splitWorkoutTile({ split: { ...split, position: 1, lastDoneOn: MON }, today: MON, doneMinutes: 58, live: { elapsedMinutes: 3 } })!;
    expect(finished).toMatchObject({ state: "done", title: "Upper", lines: ["58 min", "Next: Lower, tomorrow"], button: { label: "See workout", tone: "glass", action: "view" }, done: true });
    expect(splitWorkoutTile({ split, today: MON, checkedIn: true })).toMatchObject({ state: "done", lines: ["Next: Lower, tomorrow"] });
  });
  it("rest day shows the next workout", () => {
    const t = splitWorkoutTile({ split: { ...split, position: 2 }, today: "2026-12-30", minutes: 60 })!;
    expect(t).toMatchObject({ state: "rest", eyebrow: "Today", title: "Rest day", button: { label: "See workout", tone: "glass", action: "view" }, tap: "viewer" });
    expect(t.lines[0]).toBe("Next: Upper, tomorrow");
    expect(t.lines[1]).toMatch(/60\u00A0min$/);
    expect(t.photo).toEqual({ name: "upper", position: "16% 0" });
    expect(splitWorkoutTile({ split, today: "2027-01-02" })!.lines[0]).toBe("Next: Upper, Monday");
  });
  it("no tile before the split starts", () => {
    expect(splitWorkoutTile({ split, today: "2026-12-20" })).toBeNull();
  });
  it("a ready-made plan uses its cover and day title", () => {
    const p = { name: "Strong Start", title: "Full body A", minutes: "45", coverUrl: "https://x/c.jpg", elapsedMinutes: 0 };
    expect(planWorkoutTile({ ...p, status: "not_started" })).toMatchObject({ state: "start", title: "Full body A", lines: ["Strong Start", "45 min"], photo: { url: "https://x/c.jpg" }, tap: "plan" });
    expect(planWorkoutTile({ ...p, status: "in_progress", elapsedMinutes: 7 })).toMatchObject({ state: "in-progress", lines: ["In\u00A0progress · 7\u00A0min"] });
    expect(planWorkoutTile({ ...p, status: "done" })).toMatchObject({ state: "done", done: true });
    expect(planWorkoutTile({ ...p, status: "checked_in" })).toMatchObject({ state: "done", button: { label: "See workout" } });
  });
});

const meals: MealTileData = {
  slug: "classic-build", name: "Classic Build", week: 1, day: 1, canSeeNutrition: true, tomorrow: "Berry protein oats", eaten: [],
  meals: [
    { slot: "breakfast", label: "Berry protein oats", recipeSlug: "berry-protein-oats", time: "10 min", kcal: 460, protein: 34 },
    { slot: "lunch", label: "Turkey taco bowl", recipeSlug: "turkey-taco-bowl", time: "20 min", kcal: 610, protein: 53 },
    { slot: "snack1", label: "Pea protein shake", recipeSlug: "pea-protein-shake", time: "2 min", kcal: 160, protein: 25 },
  ],
};

describe("meal tile", () => {
  it("first meal of the day", () => {
    expect(mealTile(meals)).toMatchObject({
      state: "next", eyebrow: "Breakfast", title: "Berry protein oats", line: "460 cal · 34g protein", photo: "/meal-photos/berry-protein-oats.webp", rotate: true,
      buttons: [{ label: "Recipe", tone: "white", action: "recipe" }, { label: "Ate it", tone: "glass", action: "ate" }],
    });
  });
  it("after one is eaten it moves on to the first uneaten meal", () => {
    expect(mealTile({ ...meals, eaten: ["breakfast"] })).toMatchObject({ eyebrow: "Next: Lunch", title: "Turkey taco bowl", line: "610 cal · 53g protein" });
    expect(mealTile({ ...meals, eaten: ["lunch"] })).toMatchObject({ eyebrow: "Next: Breakfast" });
  });
  it("drinks are not flipped", () => {
    expect(mealTile({ ...meals, eaten: ["breakfast", "lunch"] })).toMatchObject({ eyebrow: "Next: Snack", rotate: false });
  });
  it("all eaten", () => {
    expect(mealTile({ ...meals, eaten: ["breakfast", "lunch", "snack1"] })).toMatchObject({
      state: "done", eyebrow: "Today's meals", title: "All eaten", line: "Tomorrow: Berry protein oats", meal: null, done: true, buttons: [{ label: "See meals", tone: "glass", action: "meals" }],
    });
  });
  it("under 18 never sees nutrition: the prep time shows instead", () => {
    const teen: MealTileData = { ...meals, canSeeNutrition: false, meals: meals.meals.map(({ kcal: _k, protein: _p, ...m }) => m) };
    expect(mealTile(teen)!.line).toBe("10 min");
    // Even if numbers slipped through, a teen's line never shows them.
    expect(mealTileLine(meals.meals[0]!, false)).toBe("10 min");
  });
  it("fruit with no recipe has no Recipe button", () => {
    const t = mealTile({ ...meals, meals: [{ slot: "snack1", label: "An apple", recipeSlug: null, time: null, kcal: 80, protein: 1 }] })!;
    expect(t.buttons.map((b) => b.label)).toEqual(["Ate it"]);
    expect(t.photo).toBeNull();
  });
  it("no meals today, no tile", () => {
    expect(mealTile({ ...meals, meals: [] })).toBeNull();
  });
  it("reads the day from the plan and drops the numbers for a teen", () => {
    const plan = {
      slug: "p", name: "P", weeks: 4,
      recipes: [{ slug: "berry-protein-oats", name: "Berry protein oats", time: "10 min", kcal: 460, protein_g: 34 }],
      entries: [
        { week: 1, day: 1, slot: "breakfast", label: "Berry protein oats", recipe_slug: "berry-protein-oats", leftovers: false },
        { week: 1, day: 1, slot: "snack1", label: "Fruit", recipe_slug: null, leftovers: false },
        { week: 1, day: 2, slot: "breakfast", label: "Tomorrow's oats", recipe_slug: "berry-protein-oats", leftovers: false },
      ],
    } as unknown as MealPlanContent;
    const adult = mealTileData(plan, MON, MON, "2026-12-29", ["breakfast", "dinner"], true);
    expect(adult).toMatchObject({ week: 1, day: 1, eaten: ["breakfast"], tomorrow: "Tomorrow's oats" });
    expect(adult.meals[0]).toMatchObject({ kcal: 460, protein: 34 });
    expect(adult.meals[1]).toMatchObject({ recipeSlug: null, kcal: 80 });
    const teen = mealTileData(plan, MON, MON, "2026-12-29", [], false);
    expect(teen.meals.every((m) => m.kcal === undefined && m.protein === undefined)).toBe(true);
  });
});

describe("crew line", () => {
  it("names the rest days left", () => {
    expect(restLeftLine("FitFam", 1)).toBe("FitFam · 1 rest day left this week");
    expect(restLeftLine("FitFam", 2)).toBe("FitFam · 2 rest days left this week");
    expect(restLeftLine("FitFam", 0)).toBe("FitFam · no rest days left this week");
    expect(restLeftLine("FitFam", undefined)).toBe("FitFam");
  });
});
