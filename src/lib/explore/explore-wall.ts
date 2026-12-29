/**
 * Discover wall: tabs, chips, what each chip keeps, the daily order, the mix of meals and
 * exercises, and the gap-free mosaic. Pure.
 */
import type { DiscoverCard } from "../discover-workouts";
import type { FocusKey } from "../workout-match";
import { HIGH_PROTEIN_G, type WallMeal } from "./explore-meals";
import { planKey, plansApart, plansInTurn, type WallPlan } from "./explore-plans";

export type ExploreTab = "explore" | "meals" | "exercises" | "plans";

/** One exercise on the wall, built on the device from the exercise library the app already keeps. */
export type WallExercise = {
  id: string;
  name: string;
  /** primary muscles as stored ("glutes", "abs") */
  muscles: string[];
  equipment: string;
  level: string | null;
  img: string;
  /** the finish picture, when there is one */
  img2: string | null;
};

/** A member's workout on the wall: the card Discover already lists, with at least a drawing or a cover. */
export type WallWorkout = DiscoverCard & { drawings: string[] };
/** null when it has neither a drawing nor its own cover: then it is left out. */
export function toWallWorkout(card: DiscoverCard): WallWorkout | null {
  const drawings = card.drawings?.length
    ? card.drawings.slice(0, 4)
    : card.drawing
      ? [card.drawing.src]
      : [];
  return drawings.length || card.coverUrl ? { ...card, drawings } : null;
}
/** "by Maya": the first name only, so it fits a small tile. */
export const workoutBy = (w: Pick<DiscoverCard, "author">) =>
  `by ${w.author === "a member" ? w.author : (w.author.split(" ")[0] ?? w.author)}`;
export function workoutLineParts(w: Pick<DiscoverCard, "author" | "exercises" | "circuit" | "minutes">) {
  return [
    workoutBy(w),
    `${w.exercises} ${w.exercises === 1 ? "exercise" : "exercises"}`,
    ...(w.circuit ? [w.circuit] : []),
    `${w.minutes} min`,
  ];
}

/** The 11 workouts built for today, one per muscle or group, in the order Discover shows them. */
export const DISCOVER_DAILY = [
  "chest",
  "back",
  "shoulders",
  "biceps",
  "triceps",
  "legs",
  "glutes",
  "core",
  "push",
  "pull",
  "full",
] as const satisfies readonly FocusKey[];
export type DailyFocus = (typeof DISCOVER_DAILY)[number];
/** One of today's workouts on the wall, as the tile, More like this and search show it. */
export type WallDaily = {
  focus: DailyFocus;
  /** "Chest", "Full body" */
  name: string;
  /** The local day it was built for. */
  date: string;
  minutes: number;
  /** The exercises, without the warm-up. */
  exercises: number;
  /** The tile's drawing: the first exercise with a picture (and its finish picture). */
  img: string | null;
  img2: string | null;
  /** The first four exercise drawings, for More like this. */
  drawings: string[];
  /** What its exercises need, as the library names it ("dumbbell", "bodyweight"). */
  gear: string[];
  /** Equipment it asks for that the member has not said they have; null when it needs nothing more. */
  needs?: "dumbbells" | "gym" | null;
};
const DAILY_NEEDS: Record<"dumbbells" | "gym", { line: string; tile: string }> = {
  dumbbells: { line: "Needs dumbbells", tile: "Dumbbells" },
  gym: { line: "Needs a gym", tile: "Gym" },
};
/** "Needs dumbbells", or null when the member has all it asks for. */
export const dailyNeedsText = (d: Pick<WallDaily, "needs">) => (d.needs ? DAILY_NEEDS[d.needs].line : null);
/** The day is part of the address: yesterday's link does not open today's workout as if it were the same. */
export const dailyKey = (d: Pick<WallDaily, "focus" | "date">) => `d.${d.focus}_${d.date}`;
export function dailyLineParts(d: WallDaily): string[] {
  const needs = dailyNeedsText(d);
  return ["Today", `${d.exercises} ${d.exercises === 1 ? "exercise" : "exercises"}`, `${d.minutes} min`, ...(needs ? [needs] : [])];
}
/**
 * "Today · 45 min" on a small tile, "Today's workout · 45 min" on a big one. When it asks for
 * equipment the member has not said they have: "Dumbbells · 45 min" and "Today's workout · Needs dumbbells".
 */
export const dailyTileSub = (d: Pick<WallDaily, "minutes" | "needs">, big: boolean) =>
  d.needs
    ? big
      ? `Today's workout · ${DAILY_NEEDS[d.needs].line}`
      : `${DAILY_NEEDS[d.needs].tile} · ${d.minutes} min`
    : `${big ? "Today's workout" : "Today"} · ${d.minutes} min`;

export type WallItem =
  | { kind: "meal"; key: string; meal: WallMeal }
  | { kind: "exercise"; key: string; ex: WallExercise }
  | { kind: "plan"; key: string; plan: WallPlan }
  | { kind: "workout"; key: string; workout: WallWorkout }
  | { kind: "daily"; key: string; daily: WallDaily }
  /** A place held for a plan, a member's workout or one of today's workouts that is still loading: an empty tile, filled in place when it arrives. */
  | { kind: "hold"; key: string; holds: "plan" | "workout" | "daily" };
export const mealKey = (slug: string) => `m.${slug}`;
export const exerciseKey = (id: string) => `e.${id}`;
export const workoutKey = (code: string) => `w.${code}`;
export { LIKE_KEY } from "./like-key";

const MUSCLE_LABEL: Record<string, string> = {
  abs: "Core",
  traps: "Upper back",
  quads: "Quads",
  hamstrings: "Hamstrings",
  calves: "Calves",
  glutes: "Glutes",
  back: "Back",
  chest: "Chest",
  shoulders: "Shoulders",
  biceps: "Biceps",
  triceps: "Triceps",
  forearms: "Forearms",
};
export const muscleLabel = (m: string) => MUSCLE_LABEL[m] ?? m.charAt(0).toUpperCase() + m.slice(1);
const EQUIPMENT_LABEL: Record<string, string> = {
  dumbbell: "Dumbbells",
  barbell: "Barbell",
  bodyweight: "No equipment",
  kettlebell: "Kettlebell",
  machine: "Machine",
  cable: "Cable",
  band: "Band",
};
/** "other" (a bench, a ball, a bar) has no useful name. */
export const equipmentLabel = (e: string): string | null => EQUIPMENT_LABEL[e] ?? null;
export const levelLabel = (l: string | null): string | null =>
  l ? l.charAt(0).toUpperCase() + l.slice(1) : null;

/** "Chest and triceps" / "Glutes, quads and hamstrings". */
export function musclesLine(muscles: readonly string[]): string {
  const names = muscles
    .slice(0, 3)
    .map(muscleLabel)
    .map((n, i) => (i ? n.toLowerCase() : n));
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
export function exerciseLineParts(e: WallExercise): string[] {
  return [musclesLine(e.muscles), equipmentLabel(e.equipment), levelLabel(e.level)].filter(
    (x): x is string => !!x,
  );
}

/* ---------------------------------- chips --------------------------------- */

export type ChipGroup =
  | "type"
  | "time"
  | "diet"
  | "protein"
  | "muscle"
  | "equipment"
  | "level"
  | "source"
  | "ptype"
  | "pgoal"
  | "place";
export type Chip = {
  id: string;
  label: string;
  group: ChipGroup;
  kind: "meal" | "exercise" | "plan";
};

const C = (id: string, label: string, group: ChipGroup, kind: Chip["kind"]): Chip => ({
  id,
  label,
  group,
  kind,
});
export const CHIPS: Record<string, Chip> = Object.fromEntries(
  [
    C("breakfast", "Breakfast", "type", "meal"),
    C("lunch", "Lunch", "type", "meal"),
    C("dinner", "Dinner", "type", "meal"),
    C("snacks", "Snacks", "type", "meal"),
    C("protein", "High protein", "protein", "meal"),
    C("t15", "15 min or less", "time", "meal"),
    C("t30", "30 min or less", "time", "meal"),
    C("vegetarian", "Vegetarian", "diet", "meal"),
    C("vegan", "Vegan", "diet", "meal"),
    C("lowcarb", "Low carb", "diet", "meal"),
    C("glutes", "Glutes", "muscle", "exercise"),
    C("legs", "Legs", "muscle", "exercise"),
    C("chest", "Chest", "muscle", "exercise"),
    C("back", "Back", "muscle", "exercise"),
    C("shoulders", "Shoulders", "muscle", "exercise"),
    C("arms", "Arms", "muscle", "exercise"),
    C("core", "Core", "muscle", "exercise"),
    C("dumbbells", "Dumbbells", "equipment", "exercise"),
    C("barbell", "Barbell", "equipment", "exercise"),
    C("none", "No equipment", "equipment", "exercise"),
    C("beginner", "Beginner", "level", "exercise"),
    C("today", "Today's workouts", "source", "exercise"),
    C("members", "Members' workouts", "source", "exercise"),
    C("wplans", "Workout plans", "ptype", "plan"),
    C("mplans", "Meal plans", "ptype", "plan"),
    C("g-muscle", "Build muscle", "pgoal", "plan"),
    C("g-fat", "Lose fat", "pgoal", "plan"),
    C("g-glutes", "Build glutes", "pgoal", "plan"),
    C("g-healthy", "Eat healthier", "pgoal", "plan"),
    C("g-start", "Just starting", "pgoal", "plan"),
    C("gym", "Gym", "place", "plan"),
    C("athome", "At home", "place", "plan"),
  ].map((c) => [c.id, c]),
);

const TAB_CHIPS: Record<ExploreTab, string[]> = {
  explore: ["protein", "glutes", "t15", "dumbbells", "vegetarian", "core", "dinner", "none"],
  meals: [
    "breakfast",
    "lunch",
    "dinner",
    "snacks",
    "protein",
    "t15",
    "t30",
    "vegetarian",
    "vegan",
    "lowcarb",
  ],
  exercises: [
    "today",
    "members",
    "glutes",
    "legs",
    "chest",
    "back",
    "shoulders",
    "arms",
    "core",
    "dumbbells",
    "barbell",
    "none",
    "beginner",
  ],
  plans: [
    "wplans",
    "mplans",
    "g-muscle",
    "g-fat",
    "g-glutes",
    "g-healthy",
    "g-start",
    "gym",
    "athome",
  ],
};

export type WallViewer = {
  /** Meals may show at all (the meal plans switch is on). */
  meals: boolean;
  /** Under 18: nothing built on numbers. */
  teen: boolean;
  /** The plans on the wall: a plan chip with none behind it is left out. */
  plans?: readonly WallPlan[];
  /** Members' workouts that are loaded: without any, their chip is left out. */
  workouts?: readonly WallWorkout[];
  /** Today's workouts by muscle, once built (null before that). Built and empty: their chip is left out. */
  daily?: readonly WallDaily[] | null;
};

export function tabsFor(v: WallViewer): ExploreTab[] {
  return v.meals ? ["explore", "meals", "exercises", "plans"] : ["explore", "exercises", "plans"];
}
export const TAB_LABEL: Record<ExploreTab, string> = {
  explore: "Explore",
  meals: "Meals",
  exercises: "Exercises",
  plans: "Plans",
};
/** Links from before the wall: ?tab=plans, meals or workouts open that tab; "foryou" or anything unknown opens Explore. No tab in the link: null (the wall keeps the tab it had). */
export function tabFromLink(tab: string | undefined): ExploreTab | null {
  if (tab === undefined) return null;
  return tab === "plans"
    ? "plans"
    : tab === "meals"
      ? "meals"
      : tab === "workouts"
        ? "exercises"
        : "explore";
}

/**
 * The chips to show. On Explore a meal chip leaves only meals and an exercise chip only exercises,
 * so once one kind is on, the other kind's chips (which could never match) are gone.
 */
export function chipsFor(tab: ExploreTab, active: readonly string[], v: WallViewer): Chip[] {
  const onKind = active.map((id) => CHIPS[id]?.kind)[0];
  const list = TAB_CHIPS[tab]
    .map((id) => CHIPS[id]!)
    .filter(
      (c) =>
        (c.kind !== "meal" || v.meals) &&
        !(c.id === "protein" && v.teen) &&
        (!onKind || c.kind === onKind),
    );
  // With the other groups' chips as they are, would this one still show something?
  const leaves = <T>(c: Chip, all: readonly T[], test: (x: T, id: string) => boolean) => {
    const others = active.filter((id) => CHIPS[id]?.group !== c.group);
    return all.some((x) => [...others, c.id].every((id) => test(x, id)));
  };
  if (tab === "plans")
    return list.filter((c) => active.includes(c.id) || leaves(c, v.plans ?? [], planMatches));
  const workouts = v.workouts ?? [];
  // "Today's workouts" and "Members' workouts" replace each other, so both stay while either is on.
  const shown = list.filter(
    (c) =>
      active.includes(c.id) ||
      (c.id === "members"
        ? workouts.length > 0
        : c.id !== "today" || v.daily == null || v.daily.length > 0),
  );
  const only = <T>(all: readonly T[], test: (x: T, id: string) => boolean) =>
    shown.filter((c) => c.group === "source" || active.includes(c.id) || leaves(c, all, test));
  if (active.includes("members")) return only(workouts, workoutMatches);
  if (active.includes("today")) return only(v.daily ?? [], dailyMatches);
  return shown;
}

/** Tap a chip: off if it was on; otherwise on, replacing the chip of the same group. A chip of the other kind starts over. */
export function toggleChip(active: readonly string[], id: string): string[] {
  const chip = CHIPS[id];
  if (!chip) return [...active];
  if (active.includes(id)) return active.filter((x) => x !== id);
  return [
    ...active.filter((x) => CHIPS[x]?.kind === chip.kind && CHIPS[x]?.group !== chip.group),
    id,
  ];
}

/** "Dinner + high protein": the wall's chips as one choice in More like this. */
export function chipsLabel(active: readonly string[]): string {
  return active
    .map((id) => CHIPS[id]?.label ?? "")
    .filter(Boolean)
    .map((l, i) => (i ? l.toLowerCase() : l))
    .join(" + ");
}

const MUSCLE_SETS: Record<string, string[]> = {
  glutes: ["glutes"],
  legs: ["quads", "hamstrings", "calves"],
  chest: ["chest"],
  back: ["back", "traps"],
  shoulders: ["shoulders"],
  arms: ["biceps", "triceps", "forearms"],
  core: ["abs"],
};

export function mealMatches(m: WallMeal, id: string): boolean {
  switch (id) {
    case "breakfast":
      return m.t === "b";
    case "lunch":
      return m.t === "l";
    case "dinner":
      return m.t === "d";
    case "snacks":
      return m.t === "s";
    case "protein":
      return m.p != null && m.p >= HIGH_PROTEIN_G;
    case "t15":
      return m.m <= 15;
    case "t30":
      return m.m <= 30;
    case "vegetarian":
      return m.f.includes("v");
    case "vegan":
      return m.f.includes("V");
    case "lowcarb":
      return m.f.includes("c");
    default:
      return false;
  }
}
export function planMatches(p: WallPlan, id: string): boolean {
  switch (id) {
    case "wplans":
      return p.kind === "workout";
    case "mplans":
      return p.kind === "meal";
    case "gym":
      return p.place === "gym";
    case "athome":
      return p.place === "home";
    default:
      return id.startsWith("g-") && p.goals.some((g) => g.id === id.slice(2));
  }
}
const HOME_GEAR = ["bodyweight", "dumbbell"];
/** A member's workout against the Exercises chips: its muscles, and what all of its moves need. */
export function workoutMatches(w: WallWorkout, id: string): boolean {
  if (id === "members") return true;
  if (MUSCLE_SETS[id]) return (w.muscles as string[]).includes(id);
  const gear = w.equipmentNames ?? [];
  switch (id) {
    case "dumbbells":
      return gear.includes("dumbbell") && gear.every((g) => HOME_GEAR.includes(g));
    case "barbell":
      return gear.includes("barbell");
    case "none":
      return gear.length > 0 && gear.every((g) => g === "bodyweight");
    default:
      return false;
  }
}
/** Which of today's workouts a muscle chip brings up. Full body has no muscle chip. */
const DAILY_FOR_CHIP: Record<string, DailyFocus[]> = {
  chest: ["chest", "push"],
  back: ["back", "pull"],
  shoulders: ["shoulders", "push"],
  arms: ["biceps", "triceps", "push", "pull"],
  legs: ["legs"],
  glutes: ["glutes"],
  core: ["core"],
};
/**
 * One of today's workouts against the Exercises chips. An equipment chip keeps it only when
 * every exercise fits: that equipment, or nothing at all. Beginner keeps none.
 */
export function dailyMatches(d: WallDaily, id: string): boolean {
  if (id === "today") return true;
  const set = DAILY_FOR_CHIP[id];
  if (set) return set.includes(d.focus);
  const just = (gear: string) =>
    d.gear.includes(gear) && d.gear.every((g) => g === gear || g === "bodyweight");
  switch (id) {
    case "dumbbells":
      return just("dumbbell");
    case "barbell":
      return just("barbell");
    case "none":
      return d.gear.length > 0 && d.gear.every((g) => g === "bodyweight");
    default:
      return false;
  }
}
const DAILY_WORDS: Record<DailyFocus, string[]> = {
  chest: ["chest"],
  back: ["back"],
  shoulders: ["shoulders", "shoulder"],
  biceps: ["biceps", "bicep"],
  triceps: ["triceps", "tricep"],
  legs: ["legs", "leg"],
  glutes: ["glutes", "glute"],
  core: ["core", "abs"],
  push: ["push"],
  pull: ["pull"],
  full: ["full body"],
};
/** Search: the muscles or groups the words name as whole words ("chest", "biceps"), in Discover's order. */
export function dailySearchFocus(q: string): DailyFocus[] {
  const text = ` ${q.toLowerCase().replace(/[^a-z]+/g, " ").trim()} `;
  return DISCOVER_DAILY.filter((k) => DAILY_WORDS[k].some((w) => text.includes(` ${w} `)));
}
export function searchDaily(all: readonly WallDaily[], q: string): WallDaily[] {
  const keys = dailySearchFocus(q);
  return all.filter((d) => keys.includes(d.focus));
}
/** Only bodyweight or dumbbell moves. */
export const noGymNeeded = (w: WallWorkout) =>
  !!w.equipmentNames?.length && w.equipmentNames.every((g) => HOME_GEAR.includes(g));
export function exerciseMatches(e: WallExercise, id: string): boolean {
  const set = MUSCLE_SETS[id];
  if (set) return e.muscles.some((m) => set.includes(m));
  switch (id) {
    case "dumbbells":
      return e.equipment === "dumbbell";
    case "barbell":
      return e.equipment === "barbell";
    case "none":
      return e.equipment === "bodyweight";
    case "beginner":
      return e.level === "beginner";
    default:
      return false;
  }
}

/* ------------------------------ the daily order ---------------------------- */

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function random(seed: string): () => number {
  let a = hash(seed) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled<T>(items: readonly T[], seed: string): T[] {
  const out = [...items];
  const next = random(seed);
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const LOOK_AHEAD = 60;
/**
 * Keeps lookalikes apart: each pick differs from the last `apart` picks in `a` (the main thing),
 * and from the one before it in `b` when that is possible. Order otherwise stays as given.
 */
export function spreadOut<T>(
  items: readonly T[],
  a: (x: T) => string,
  b: (x: T) => string,
  apart = 4,
): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (pool.length) {
    const recent = out.slice(-apart).map(a);
    const last = out.length ? b(out[out.length - 1]!) : null;
    const reach = Math.min(pool.length, LOOK_AHEAD);
    let pick = -1,
      fallback = -1;
    for (let i = 0; i < reach; i++) {
      if (recent.includes(a(pool[i]!))) continue;
      if (fallback < 0) fallback = i;
      if (b(pool[i]!) !== last) {
        pick = i;
        break;
      }
    }
    if (pick < 0) pick = fallback >= 0 ? fallback : 0;
    out.push(pool.splice(pick, 1)[0]!);
  }
  return out;
}

/* --------------------------------- mosaic --------------------------------- */

export const BLOCK = 12;
export type Cell = { col: 1 | 2 | 3; row: number; big: boolean };

/**
 * Three columns of squares. A block of 12: a 2x2 on the left with two small beside it, a row of
 * three, a 2x2 on the right with two small beside it, a row of three. The last, unfinished block
 * only gets a 2x2 when the tiles beside it exist too, so a short list ends with at most a row
 * that stops early and never has a hole inside.
 */
export function mosaicCells(total: number): Cell[] {
  const cells: Cell[] = [];
  for (let start = 0; start < total; start += BLOCK) {
    const n = Math.min(BLOCK, total - start);
    const top = (start / BLOCK) * 6;
    const firstBig = n >= 3,
      secondBig = n >= 9;
    for (let i = 0; i < n; i++) {
      let cell: Cell;
      if (i < 3) {
        cell = firstBig
          ? i === 0
            ? { col: 1, row: top + 1, big: true }
            : { col: 3, row: top + i, big: false }
          : { col: (i + 1) as 1 | 2 | 3, row: top + 1, big: false };
      } else if (i < 6) cell = { col: (i - 2) as 1 | 2 | 3, row: top + 3, big: false };
      else if (i < 9) {
        cell = secondBig
          ? i === 6
            ? { col: 2, row: top + 4, big: true }
            : { col: 1, row: top + (i - 3), big: false }
          : { col: (i - 5) as 1 | 2 | 3, row: top + 4, big: false };
      } else cell = { col: (i - 8) as 1 | 2 | 3, row: top + 6, big: false };
      cells.push(cell);
    }
  }
  return cells;
}
export const isBigAt = (index: number, total: number): boolean => {
  const i = index % BLOCK,
    n = Math.min(BLOCK, total - (index - i));
  return (i === 0 && n >= 3) || (i === 6 && n >= 9);
};

/* ---------------------------------- the wall ------------------------------ */

/** Explore's block: 7 meals and 5 exercises (about 60 / 40). The first 2x2 is a meal, the second an exercise. */
const MIX: ("m" | "e")[] = ["m", "e", "m", "m", "e", "m", "e", "m", "m", "e", "m", "e"];

const mealA = (m: WallMeal) => m.i ?? m.n.split(" ")[0]!.toLowerCase();
const mealB = (m: WallMeal) => m.t;
const exA = (e: WallExercise) => e.muscles[0] ?? "";
const exB = (e: WallExercise) => e.equipment;

export type WallInput = {
  tab: ExploreTab;
  chips: readonly string[];
  /** null: meals are off, or could not be loaded. Then the wall has no meals. */
  meals: readonly WallMeal[] | null;
  exercises: readonly WallExercise[];
  /** Every plan this member can reach (current ones are left out here). Empty while loading or when they failed. */
  plans?: readonly WallPlan[];
  /** Members' workouts loaded so far. */
  workouts?: readonly WallWorkout[];
  /** Today's workouts by muscle, in Discover's order. Only the Exercises tab shows them. */
  daily?: readonly WallDaily[];
  /** Changes once a day (member + local date), so the order is new each day and steady during a visit. */
  seed: string;
  /** Still loading: their places on the wall are held, so nothing moves when they arrive. */
  pending?: { plans?: boolean; workouts?: boolean; daily?: boolean };
  /**
   * The tiles already on the screen, in order. They keep their places whatever arrives later
   * (plans, more members' workouts); only what comes after them is decided again.
   */
  keep?: readonly string[];
};

const asMeal = (meal: WallMeal): WallItem => ({ kind: "meal", key: mealKey(meal.s), meal });
const asEx = (ex: WallExercise): WallItem => ({ kind: "exercise", key: exerciseKey(ex.id), ex });
const asPlan = (plan: WallPlan): WallItem => ({ kind: "plan", key: planKey(plan), plan });
const asWorkout = (workout: WallWorkout): WallItem => ({
  kind: "workout",
  key: workoutKey(workout.code),
  workout,
});

const asDaily = (daily: WallDaily): WallItem => ({ kind: "daily", key: dailyKey(daily), daily });
/** Today's workouts on Exercises: one at least every third tile after the last. */
const DAILY_EVERY = 3;
const isBigSlot = (index: number) => index % BLOCK === 0 || index % BLOCK === 6;
/** Where each tile sits while the blocks around it are whole, to tell which tiles share an edge. */
const GRID = mosaicCells(BLOCK * 6);
function tilesTouch(a: number, b: number): boolean {
  const x = GRID[a],
    y = GRID[b];
  if (!x || !y) return false;
  const sx = x.big ? 2 : 1,
    sy = y.big ? 2 : 1;
  const colsOverlap = x.col < y.col + sy && y.col < x.col + sx;
  const rowsOverlap = x.row < y.row + sy && y.row < x.row + sx;
  const colsMeet = x.col + sx === y.col || y.col + sy === x.col;
  const rowsMeet = x.row + sx === y.row || y.row + sy === x.row;
  return (colsOverlap && rowsMeet) || (rowsOverlap && colsMeet);
}

/** Explore: a plan on these two spots of every block of 12 (about every 6 tiles), never a 2x2. */
const PLAN_SLOTS = [4, 10];
/** Explore: a member's workout about every 10 tiles. These never land on a 2x2 or a plan's spot. */
const isWorkoutSpot = (tab: ExploreTab, index: number) =>
  tab === "explore" ? index % 10 === 7 : tab === "exercises" && index % 6 === 4;

export function buildWall(input: WallInput): WallItem[] {
  const { tab, chips, meals, exercises, seed } = input;
  const mealChips = chips.filter((id) => CHIPS[id]?.kind === "meal");
  const exChips = chips.filter((id) => CHIPS[id]?.kind === "exercise");
  const membersOnly = tab === "exercises" && exChips.includes("members");
  const todayOnly = tab === "exercises" && exChips.includes("today");
  const wantMeals = !!meals && (tab === "explore" || tab === "meals") && !exChips.length;
  const wantExercises =
    (tab === "explore" || tab === "exercises") && !mealChips.length && !membersOnly && !todayOnly;
  const m = wantMeals
    ? spreadOut(
        shuffled(
          meals!.filter((x) => mealChips.every((id) => mealMatches(x, id))),
          `${seed}:m`,
        ),
        mealA,
        mealB,
      )
    : [];
  const e = wantExercises
    ? spreadOut(
        shuffled(
          exercises.filter((x) => exChips.every((id) => exerciseMatches(x, id))),
          `${seed}:e`,
        ),
        exA,
        exB,
        2,
      )
    : [];
  // Plans: their own tab (with its chips), and sprinkled over Explore while no chip is on.
  const p =
    tab === "plans"
      ? plansApart(
          plansInTurn(input.plans ?? []).filter((x) => chips.every((id) => planMatches(x, id))),
        )
      : tab === "explore" && !chips.length
        ? plansApart(shuffled(plansInTurn(input.plans ?? []), `${seed}:p`))
        : [];
  // Members' workouts: Explore without chips, and Exercises (with the chips that can match one).
  const w =
    (tab === "explore" && !chips.length) || tab === "exercises"
      ? (input.workouts ?? []).filter((x) => exChips.every((id) => workoutMatches(x, id)))
      : [];

  // Today's workouts: the Exercises tab only. With their own chip or a muscle chip they lead; otherwise they are spread out.
  const d =
    tab === "exercises"
      ? (input.daily ?? []).filter((x) => exChips.every((id) => dailyMatches(x, id)))
      : [];
  const muscleChip = exChips.find((id) => CHIPS[id]?.group === "muscle");
  const dailyLead = todayOnly || !!muscleChip;

  const pools = new Map<string, WallItem>();
  for (const x of d) pools.set(dailyKey(x), asDaily(x));
  for (const x of m) pools.set(mealKey(x.s), asMeal(x));
  for (const x of e) pools.set(exerciseKey(x.id), asEx(x));
  for (const x of p) pools.set(planKey(x), asPlan(x));
  for (const x of w) pools.set(workoutKey(x.code), asWorkout(x));
  // What is already on the screen stays where it is; the rest is what is still to place.
  const keep = (input.keep ?? []).filter((key) => pools.has(key) || key.startsWith("h."));
  const kept = new Set(keep);
  const mq = m.filter((x) => !kept.has(mealKey(x.s)));
  const eq = e.filter((x) => !kept.has(exerciseKey(x.id)));
  const pq = p.filter((x) => !kept.has(planKey(x)));
  const wq = w.filter((x) => !kept.has(workoutKey(x.code)));
  const dq = d.filter((x) => !kept.has(dailyKey(x)));
  const holdPlans = !!input.pending?.plans && tab === "explore" && !chips.length;
  const holdWorkouts =
    !!input.pending?.workouts && ((tab === "explore" && !chips.length) || tab === "exercises");
  const holdDaily =
    !!input.pending?.daily &&
    tab === "exercises" &&
    !membersOnly &&
    !exChips.includes("beginner");
  const out: WallItem[] = [];

  if (tab === "plans") {
    for (const key of keep) {
      const item = pools.get(key);
      if (item) out.push(item);
    }
    return [...out, ...pq.map(asPlan)];
  }

  // Mixed with meals, exercises are capped at the share the block gives them (5 of 12).
  let left = mq.length ? Math.min(eq.length, Math.ceil((mq.length * 5) / 7)) : eq.length;
  // A 2x2 exercise is one that moves: the next in line that has both pictures.
  const takeExercise = (big: boolean): WallExercise | undefined => {
    if (left <= 0) return undefined;
    left -= 1;
    const at = big ? eq.findIndex((x) => x.img2) : 0;
    return eq.splice(Math.max(0, at), 1)[0];
  };
  /** The next meal or exercise for this spot, following the block's mix. */
  const base = (slot: number): WallItem | undefined => {
    const wantsMeal = MIX[slot] === "m";
    const ex = (!wantsMeal || !mq.length) && left > 0 ? takeExercise(slot === 0 || slot === 6) : undefined;
    if (ex) return asEx(ex);
    return mq.length ? asMeal(mq.shift()!) : undefined;
  };
  const hold = (holds: "plan" | "workout" | "daily"): WallItem => ({
    kind: "hold",
    key: `h.${holds[0]}.${out.length}`,
    holds,
  });
  for (const key of keep) {
    const item = pools.get(key);
    if (item) {
      out.push(item);
      continue;
    }
    // A held place: what it waited for, once that is here; if there is none after all, the next meal or exercise.
    const held = key.startsWith("h.p.") ? "plan" : key.startsWith("h.d.") ? "daily" : "workout";
    if (held === "plan" ? holdPlans : held === "daily" ? holdDaily : holdWorkouts)
      out.push(hold(held));
    else {
      const plan = held === "plan" ? pq.shift() : undefined;
      const daily = held === "daily" ? dq.shift() : undefined;
      const workout = held === "workout" ? wq.shift() : undefined;
      const filled = plan
        ? asPlan(plan)
        : daily
          ? asDaily(daily)
          : workout
            ? asWorkout(workout)
            : base(out.length % BLOCK);
      if (filled) out.push(filled);
    }
  }
  // Today's workouts still to place; while they are being built, that many places are held.
  const isDaily = (x: WallItem) => x.kind === "daily" || (x.kind === "hold" && x.holds === "daily");
  let dailyHolds = holdDaily
    ? Math.max(
        0,
        (todayOnly ? 0 : muscleChip ? (DAILY_FOR_CHIP[muscleChip]?.length ?? 0) : DISCOVER_DAILY.length) -
          out.filter(isDaily).length,
      )
    : 0;
  /**
   * Leading: one after the other at the top. Spread out: the first tile, then about every third:
   * never a 2x2 after the first, never a member's workout's spot, and never a tile that shares an
   * edge with another of today's workouts (beside it or right under it).
   */
  const dailyDue = (index: number) => {
    if (dailyLead) return true;
    let lastAt = out.length - 1;
    while (lastAt >= 0 && !isDaily(out[lastAt]!)) lastAt -= 1;
    if (lastAt < 0 && index === 0) return true;
    if (index < lastAt + DAILY_EVERY || isBigSlot(index) || isWorkoutSpot(tab, index)) return false;
    return !out.some((x, at) => isDaily(x) && tilesTouch(at, index));
  };

  const last = () => out.at(-1)?.kind;
  for (;;) {
    const index = out.length;
    const slot = index % BLOCK;
    if (tab === "explore" && PLAN_SLOTS.includes(slot) && (pq.length || holdPlans)) {
      // Something has to follow a held place, or it would be the last tile of the wall.
      if (pq.length) out.push(asPlan(pq.shift()!));
      else if (mq.length || left > 0) out.push(hold("plan"));
      else break;
      continue;
    }
    if ((dq.length || dailyHolds > 0) && dailyDue(index)) {
      if (dq.length) out.push(asDaily(dq.shift()!));
      else if (left > 0) {
        out.push(hold("daily"));
        dailyHolds -= 1;
      } else break;
      continue;
    }
    if (isWorkoutSpot(tab, index) && (wq.length || holdWorkouts)) {
      if (wq.length) out.push(asWorkout(wq.shift()!));
      else if (mq.length || left > 0) out.push(hold("workout"));
      else break;
      continue;
    }
    const next = base(slot);
    if (next) out.push(next);
    // Meals and exercises ran out: the others continue, taking turns while both last.
    else if (dq.length) out.push(asDaily(dq.shift()!));
    else if (pq.length && (last() !== "plan" || !wq.length)) out.push(asPlan(pq.shift()!));
    else if (wq.length) out.push(asWorkout(wq.shift()!));
    else break;
  }
  return out;
}

/** Tiles are added a few blocks at a time; always whole blocks, so the grid never shows a half-built one mid-list. */
export const FIRST_TILES = BLOCK * 3;
export const MORE_TILES = BLOCK * 3;
export const shownCount = (wanted: number, total: number) =>
  Math.min(total, Math.ceil(wanted / BLOCK) * BLOCK);

/**
 * Which values of the line under a name go on which row, from their measured widths: as many
 * as fit, a dot only between two values on the same row. A row never starts or ends with a dot,
 * and a value is never broken (one wider than the row gets a row of its own).
 */
export function lineRows(widths: readonly number[], dot: number, max: number): number[][] {
  const rows: number[][] = [];
  let used = 0;
  widths.forEach((w, i) => {
    const row = rows.at(-1);
    if (row && used + dot + w <= max) {
      row.push(i);
      used += dot + w;
    } else {
      rows.push([i]);
      used = w;
    }
  });
  return rows;
}
