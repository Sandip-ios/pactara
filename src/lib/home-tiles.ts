/**
 * Home's "Today" tiles (new version): which tiles show and what each says.
 * Pure: the screen only draws what these return.
 */
import { dayEntries, FRUIT, planToday } from "@/lib/meal-plans/plan-view";
import { recipeIsDrink, recipePhotoUrl } from "@/lib/meal-plans/recipe-photos";
import type { MealPlanContent, MealSlot } from "@/lib/meal-plans/types";
import { DAY_NAMES, extrasLine, PART_PHOTO, photoX, SLOT_LABEL } from "@/lib/plan-setup-flow";
import { nextSplitWorkout, partForDate, type SavedSplit, type SplitPart } from "@/lib/training-split";

/* --------------------------------- layout --------------------------------- */

export type TilesLayout = { tiles: ("workout" | "meal" | "entry")[]; full: boolean; height: number };
export const TILE_HEIGHT = 288;
export const TILE_HEIGHT_FULL = 252;
/** Two tiles side by side; one alone is full width; with neither a workout source nor a meal plan the entry tile shows. */
export function tilesLayout(has: { workout: boolean; meal: boolean }): TilesLayout {
  if (has.workout && has.meal) return { tiles: ["workout", "meal"], full: false, height: TILE_HEIGHT };
  if (has.workout) return { tiles: ["workout"], full: true, height: TILE_HEIGHT_FULL };
  if (has.meal) return { tiles: ["meal"], full: true, height: TILE_HEIGHT_FULL };
  return { tiles: ["entry"], full: true, height: TILE_HEIGHT_FULL };
}

export const ENTRY_TILE = {
  photo: "hero", position: "50% 30%", eyebrow: "New", title: "Plan your workouts and meals",
  line: "So you don't have to guess what to train and eat.", button: "Let's go",
} as const;

/* ------------------------------ workout tile ------------------------------ */

export type TileButton = { label: string; tone: "purple" | "white" | "glass" };
export type WorkoutTileState = "start" | "in-progress" | "done" | "rest";
export type WorkoutTileAction = "start" | "resume" | "view" | "week";
export type WorkoutTile = {
  state: WorkoutTileState;
  eyebrow: string;
  title: string;
  /** At most two short lines under the title. */
  lines: string[];
  /** A plan-setup photo (by name, with its crop) or a plan's own cover. */
  photo: { name: string; position: string } | { url: string } | null;
  button: TileButton & { action: WorkoutTileAction };
  /** What a tap outside the button opens. */
  tap: "viewer" | "week" | "plan";
  done: boolean;
};

/** Upper sits at 16% 0; the others use the crop the setup screens use. */
export function partPhoto(part: SplitPart): { name: string; position: string } {
  const name = PART_PHOTO[part];
  return { name, position: name === "upper" ? "16% 0" : `${photoX(name)}% 0` };
}

/** "tomorrow", then the weekday. */
export const nextDayWord = (offset: number, weekday: number) => (offset === 1 ? "tomorrow" : DAY_NAMES[weekday] ?? "");
export const nextLine = (part: string, offset: number, weekday: number) => `Next: ${part}, ${nextDayWord(offset, weekday)}`;
/** Parts joined with a dot: each part holds together (non-breaking spaces inside), so a line only wraps at a dot. */
export const dotLine = (parts: readonly (string | null | undefined | false)[]) =>
  parts.filter((p): p is string => !!p).map((p) => p.replace(/ /g, "\u00A0")).join(" · ");
const movesMinutes = (moves: number | null | undefined, minutes: number | null | undefined) =>
  dotLine([moves ? `${moves} ${moves === 1 ? "move" : "moves"}` : null, minutes ? `${minutes} min` : null]);

export type SplitTileInput = {
  split: SavedSplit;
  today: string;
  /** Today's built workout, when the library could build it. */
  moves?: number | null | undefined;
  /** The length their workouts are set up for. */
  minutes?: number | null | undefined;
  /** A workout is running in the logger. */
  live?: { elapsedMinutes: number } | null | undefined;
  /** Checked in today (finishing in the logger shows through the split's own last day). */
  checkedIn?: boolean | undefined;
  /** How long today's finished workout took, when known. */
  doneMinutes?: number | null | undefined;
};

/** The workout tile of a member who trains by a split; null when the split can't be read (then there is no workout tile). */
export function splitWorkoutTile(i: SplitTileInput): WorkoutTile | null {
  const day = partForDate(i.split, i.today);
  if (!day) return null;
  const next = nextSplitWorkout(i.split, i.today);
  const nextText = next ? nextLine(next.day.part, next.offset, next.weekday) : null;
  if (day.rest) {
    const extras = next && next.day.part !== "Mobility" ? extrasLine(next.day.abs, next.day.calves, "With") : null;
    const meta = dotLine([extras, i.minutes ? `${i.minutes} min` : null]);
    return {
      state: "rest", eyebrow: "Today", title: "Rest day", lines: [nextText, meta || null].filter((l): l is string => !!l),
      photo: next ? partPhoto(next.day.part) : null, // The week has its own link above the tiles, so the button shows the workout that comes next.
      button: next ? { label: "See workout", tone: "glass", action: "view" } : { label: "See my week", tone: "glass", action: "week" }, tap: next ? "viewer" : "week", done: false,
    };
  }
  const photo = partPhoto(day.part);
  const done = i.split.lastDoneOn === i.today || !!i.checkedIn;
  if (i.live && !done) {
    return { state: "in-progress", eyebrow: "Today's workout", title: day.part, lines: [dotLine(["In progress", `${i.live.elapsedMinutes} min`])], photo, button: { label: "Resume", tone: "purple", action: "resume" }, tap: "viewer", done: false };
  }
  if (done) {
    return {
      state: "done", eyebrow: "Today's workout", title: day.part, lines: [i.doneMinutes ? `${i.doneMinutes} min` : null, nextText].filter((l): l is string => !!l),
      photo, button: { label: "See workout", tone: "glass", action: "view" }, tap: "viewer", done: true,
    };
  }
  const extras = day.part === "Mobility" ? null : extrasLine(day.abs, day.calves, "With");
  return {
    state: "start", eyebrow: "Today's workout", title: day.part, lines: [extras, movesMinutes(i.moves, i.minutes) || null].filter((l): l is string => !!l),
    photo, button: { label: "Start", tone: "purple", action: "start" }, tap: "viewer", done: false,
  };
}

export type PlanTileInput = {
  name: string;
  title: string;
  minutes: string;
  coverUrl: string | null;
  status: "not_started" | "in_progress" | "done" | "checked_in";
  elapsedMinutes: number;
};
/** The workout tile of a member on a ready-made plan: its cover and the day's title. A plan wins over a split. */
export function planWorkoutTile(p: PlanTileInput): WorkoutTile {
  const photo = p.coverUrl ? { url: p.coverUrl } : null;
  const base = { eyebrow: "Today's workout", title: p.title || p.name, photo, tap: "plan" as const };
  if (p.status === "in_progress") return { ...base, state: "in-progress", lines: [dotLine(["In progress", `${p.elapsedMinutes} min`])], button: { label: "Resume", tone: "purple", action: "resume" }, done: false };
  if (p.status === "done" || p.status === "checked_in") return { ...base, state: "done", lines: [p.name], button: { label: "See workout", tone: "glass", action: "view" }, done: true };
  return { ...base, state: "start", lines: [p.name, p.minutes ? (/^\d+$/.test(p.minutes) ? `${p.minutes} min` : p.minutes) : null].filter((l): l is string => !!l), button: { label: "Start", tone: "purple", action: "start" }, done: false };
}

/* -------------------------------- meal tile -------------------------------- */

/** One of today's meals as the tile needs it. Numbers are absent for under-18 members (dropped on the server). */
export type TileMeal = { slot: MealSlot; /** The meal it is eaten at, for 2 or 3 meals a day. */ sitting?: MealSlot | undefined; label: string; recipeSlug: string | null; time: string | null; kcal?: number | undefined; protein?: number | undefined };
export type MealTileData = {
  slug: string;
  name: string;
  week: number;
  day: number;
  canSeeNutrition: boolean;
  meals: TileMeal[];
  eaten: MealSlot[];
  /** Tomorrow's first meal, for "Tomorrow: …". */
  tomorrow: string | null;
};

export type MealTile = {
  state: "next" | "done";
  eyebrow: string;
  title: string;
  line: string | null;
  photo: string | null;
  /** Plates are shot from above and flipped so the food shows under the text; drinks in a glass stay upright. */
  rotate: boolean;
  /** The meal "Recipe" opens and "Ate it" ticks; null once all are eaten. */
  meal: TileMeal | null;
  buttons: (TileButton & { action: "recipe" | "ate" | "meals" })[];
  done: boolean;
};

/** Today's meals from the plan content, in the order the plan's day view shows them. */
export function tileMeals(plan: Pick<MealPlanContent, "entries" | "recipes">, week: number, day: number, canSeeNutrition: boolean): TileMeal[] {
  const recipes = new Map(plan.recipes.map((r) => [r.slug, r]));
  return dayEntries(plan, week, day).map((e) => {
    const r = e.recipe_slug ? recipes.get(e.recipe_slug) : undefined;
    const numbers = !canSeeNutrition ? {} : r ? { kcal: r.kcal, protein: r.protein_g } : { kcal: FRUIT.kcal, protein: FRUIT.protein_g };
    return { slot: e.slot, ...(e.sitting ? { sitting: e.sitting } : {}), label: e.label, recipeSlug: r ? r.slug : null, time: r?.time ?? null, ...numbers };
  });
}

/** Everything the meal tile reads for one local day. */
export function mealTileData(
  plan: Pick<MealPlanContent, "slug" | "name" | "weeks" | "entries" | "recipes">, startedOn: string, today: string, tomorrow: string, eaten: MealSlot[], canSeeNutrition: boolean,
): MealTileData {
  const { week, day } = planToday(startedOn, today, plan.weeks);
  const next = planToday(startedOn, tomorrow, plan.weeks);
  const meals = tileMeals(plan, week, day, canSeeNutrition);
  const slots = new Set(meals.map((m) => m.slot));
  return {
    slug: plan.slug, name: plan.name, week, day, canSeeNutrition, meals, eaten: [...new Set(eaten.filter((s) => slots.has(s)))],
    tomorrow: dayEntries(plan, next.week, next.day)[0]?.label ?? null,
  };
}

/** "610 cal · 53g protein"; under 18 never sees nutrition, so the prep time shows instead. */
export function mealTileLine(m: TileMeal, canSeeNutrition: boolean): string | null {
  if (!canSeeNutrition) return m.time;
  if (m.kcal == null) return m.time;
  return m.protein == null ? `${m.kcal} cal` : `${m.kcal} cal · ${m.protein}g protein`;
}

/** The meal tile; null when today has no meals (then there is no meal tile). */
export function mealTile(d: MealTileData): MealTile | null {
  if (!d.meals.length) return null;
  const eaten = new Set(d.eaten);
  const meal = d.meals.find((m) => !eaten.has(m.slot)) ?? null;
  if (!meal) {
    const last = d.meals[d.meals.length - 1]!;
    return {
      state: "done", eyebrow: "Today's meals", title: "All eaten", line: d.tomorrow ? `Tomorrow: ${d.tomorrow}` : null,
      photo: recipePhotoUrl(last.recipeSlug), rotate: !recipeIsDrink(last.label), meal: null, buttons: [{ label: "See meals", tone: "glass", action: "meals" }], done: true,
    };
  }
  const label = SLOT_LABEL[meal.sitting ?? meal.slot];
  return {
    state: "next", eyebrow: eaten.size === 0 ? label : `Next: ${label}`, title: meal.label, line: mealTileLine(meal, d.canSeeNutrition),
    photo: recipePhotoUrl(meal.recipeSlug), rotate: !recipeIsDrink(meal.label), meal,
    buttons: [...(meal.recipeSlug ? [{ label: "Recipe", tone: "white" as const, action: "recipe" as const }] : []), { label: "Ate it", tone: "glass", action: "ate" }], done: false,
  };
}

/* -------------------------------- crew line -------------------------------- */

/** "FitFam · 1 rest day left this week" under "No check-in needed". */
export function restLeftLine(name: string, restLeft: number | null | undefined): string {
  if (restLeft == null) return name;
  return `${name} · ${restLeft === 0 ? "no rest days" : restLeft === 1 ? "1 rest day" : `${restLeft} rest days`} left this week`;
}
