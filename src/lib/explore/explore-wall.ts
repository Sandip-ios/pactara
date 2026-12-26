/**
 * Discover wall: tabs, chips, what each chip keeps, the daily order, the mix of meals and
 * exercises, and the gap-free mosaic. Pure.
 */
import { HIGH_PROTEIN_G, type WallMeal } from "./explore-meals";

export type ExploreTab = "explore" | "meals" | "exercises";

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

export type WallItem =
  | { kind: "meal"; key: string; meal: WallMeal }
  | { kind: "exercise"; key: string; ex: WallExercise };
export const mealKey = (slug: string) => `m.${slug}`;
export const exerciseKey = (id: string) => `e.${id}`;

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

export type ChipGroup = "type" | "time" | "diet" | "protein" | "muscle" | "equipment" | "level";
export type Chip = { id: string; label: string; group: ChipGroup; kind: "meal" | "exercise" };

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
};

export type WallViewer = {
  /** Meals may show at all (the meal plans switch is on). */
  meals: boolean;
  /** Under 18: nothing built on numbers. */
  teen: boolean;
};

export function tabsFor(v: WallViewer): ExploreTab[] {
  return v.meals ? ["explore", "meals", "exercises"] : ["explore", "exercises"];
}
export const TAB_LABEL: Record<ExploreTab, string> = {
  explore: "Explore",
  meals: "Meals",
  exercises: "Exercises",
};

/**
 * The chips to show. On Explore a meal chip leaves only meals and an exercise chip only exercises,
 * so once one kind is on, the other kind's chips (which could never match) are gone.
 */
export function chipsFor(tab: ExploreTab, active: readonly string[], v: WallViewer): Chip[] {
  const onKind = active.map((id) => CHIPS[id]?.kind)[0];
  return TAB_CHIPS[tab]
    .map((id) => CHIPS[id]!)
    .filter(
      (c) =>
        (c.kind === "exercise" || v.meals) &&
        !(c.id === "protein" && v.teen) &&
        (!onKind || c.kind === onKind),
    );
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

/** Puts exercises that have both pictures on the 2x2 spots, which are the ones that move. */
function moversOnBig(list: WallExercise[], bigAt: (index: number) => boolean): WallExercise[] {
  const out = [...list];
  for (let i = 0; i < out.length; i++) {
    if (!bigAt(i) || out[i]!.img2) continue;
    let j = -1;
    for (let k = i + 1; k < out.length; k++)
      if (out[k]!.img2 && !bigAt(k)) {
        j = k;
        break;
      }
    if (j < 0)
      for (let k = 0; k < i; k++)
        if (out[k]!.img2 && !bigAt(k)) {
          j = k;
          break;
        }
    if (j >= 0) [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export type WallInput = {
  tab: ExploreTab;
  chips: readonly string[];
  /** null: meals are off, or could not be loaded. Then the wall is exercises only. */
  meals: readonly WallMeal[] | null;
  exercises: readonly WallExercise[];
  /** Changes once a day (member + local date), so the order is new each day and steady during a visit. */
  seed: string;
};

export function buildWall({ tab, chips, meals, exercises, seed }: WallInput): WallItem[] {
  const mealChips = chips.filter((id) => CHIPS[id]?.kind === "meal");
  const exChips = chips.filter((id) => CHIPS[id]?.kind === "exercise");
  const wantMeals = !!meals && tab !== "exercises" && !exChips.length;
  const wantExercises = tab !== "meals" && !mealChips.length;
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
  const asMeal = (meal: WallMeal): WallItem => ({ kind: "meal", key: mealKey(meal.s), meal });
  const asEx = (ex: WallExercise): WallItem => ({ kind: "exercise", key: exerciseKey(ex.id), ex });
  if (!m.length) return moversOnBig(e, (i) => isBigAt(i, e.length)).map(asEx);
  if (!e.length) return m.map(asMeal);

  // Mixed: follow the block while both last, with exercises capped at the share the block gives them.
  const share = Math.min(e.length, Math.ceil((m.length * 5) / 7));
  const queue = [...e];
  const out: WallItem[] = [];
  let mi = 0,
    used = 0;
  // A 2x2 exercise is one that moves: the next in line that has both pictures.
  const takeExercise = (big: boolean): WallExercise | undefined => {
    used += 1;
    const at = big ? queue.findIndex((x) => x.img2) : 0;
    return queue.splice(Math.max(0, at), 1)[0];
  };
  while (mi < m.length || used < share) {
    const slot = out.length % BLOCK;
    const want = MIX[slot]!;
    if ((want === "m" && mi < m.length) || used >= share) out.push(asMeal(m[mi++]!));
    else {
      const ex = takeExercise(slot === 6);
      if (ex) out.push(asEx(ex));
      else if (mi < m.length) out.push(asMeal(m[mi++]!));
      else break;
    }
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
