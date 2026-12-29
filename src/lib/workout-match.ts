/**
 * Workout Match (new version): pure rules for the setup, the focus-to-parts
 * map, the time note and the deck builder. No React, no I/O.
 */
import { PARTS, muscleLabel, type Part } from "@/lib/muscle-parts";
import { exercisePopularity, exercisePopularityScore } from "@/lib/exercise-popularity";
import type { SplitPart } from "@/lib/training-split";

export type MatchEquipment = "gym" | "dumbbells" | "kettlebells" | "bands" | "bodyweight";
export type MatchLevel = "beginner" | "intermediate" | "advanced";
export type MatchGoal = "muscle" | "strength" | "fat" | "active";
export type MatchMinutes = 20 | 30 | 45 | 60;
export type FocusKey = "push" | "pull" | "legs" | "full" | "chest" | "back" | "shoulders" | "arms" | "biceps" | "triceps" | "glutes" | "core" | "back_bis" | "chest_tris" | "upper" | "lower" | "legs_split" | "quads" | "hamstrings" | "mobility";

export type MatchSetup = { equipment: MatchEquipment[]; level: MatchLevel; goal: MatchGoal; minutes: MatchMinutes | null };

export const EQUIPMENT_CHOICES: { key: MatchEquipment; title: string; subtitle?: string; short: string }[] = [
  { key: "gym", title: "Full gym", subtitle: "Machines, cables, barbells", short: "Full gym" },
  { key: "dumbbells", title: "Dumbbells", short: "Dumbbells" },
  { key: "kettlebells", title: "Kettlebells", short: "Kettlebells" },
  { key: "bands", title: "Resistance bands", short: "Bands" },
  { key: "bodyweight", title: "Bodyweight only", short: "Bodyweight" },
];
export const LEVEL_CHOICES: { key: MatchLevel; title: string }[] = [
  { key: "beginner", title: "Beginner" },
  { key: "intermediate", title: "Intermediate" },
  { key: "advanced", title: "Advanced" },
];
export const GOAL_CHOICES: { key: MatchGoal; title: string; subtitle: string }[] = [
  { key: "muscle", title: "Build muscle", subtitle: "8–12 reps, moderate rest" },
  { key: "strength", title: "Get stronger", subtitle: "4–6 reps, longer rest" },
  { key: "fat", title: "Burn fat", subtitle: "Circuits, shorter rest" },
  { key: "active", title: "Stay active", subtitle: "Lighter, full body" },
];
export const TIME_CHOICES: { key: MatchMinutes; title: string; subtitle: string }[] = [
  { key: 20, title: "20 min", subtitle: "About 4 exercises" },
  { key: 30, title: "30 min", subtitle: "About 5 exercises" },
  { key: 45, title: "45 min", subtitle: "About 7 exercises" },
  { key: 60, title: "60+ min", subtitle: "8 or more exercises" },
];
export const EXERCISE_COUNT: Record<MatchMinutes, number> = { 20: 4, 30: 5, 45: 7, 60: 9 };

type Focus = { key: FocusKey; title: string; subtitle: string; phrase: string; name: string; parts: string[] };
const CHEST = ["chest_upper", "chest_middle", "chest_lower"];
const BACK = ["back_lats", "back_upper", "traps_upper", "traps_lower", "back_lower"];
const BICEPS = ["biceps_long", "biceps_short", "biceps_brachialis", "biceps_brachioradialis"];
const TRICEPS = ["triceps_long", "triceps_lateral"];
/** The picker's cards, in order. */
export const FOCUSES: Focus[] = [
  { key: "push", title: "Push", subtitle: "Chest · shoulders · tris", phrase: "chest, shoulders and triceps", name: "Push", parts: [...CHEST, "delts_front", "delts_side", "delts_rear", ...TRICEPS] },
  { key: "pull", title: "Pull", subtitle: "Back · biceps", phrase: "back, biceps and rear delts", name: "Pull", parts: [...BACK, ...BICEPS, "delts_rear"] },
  { key: "legs", title: "Legs", subtitle: "Quads · glutes · calves", phrase: "legs", name: "Legs", parts: ["quads_rectus", "quads_lateralis", "quads_medialis", "hamstrings_hinge", "hamstrings_curl", "glutes_max", "glutes_medius", "calves_gastroc", "calves_soleus"] },
  { key: "full", title: "Full body", subtitle: "Everything, lighter", phrase: "whole body", name: "Full Body", parts: ["chest_middle", "back_lats", "quads_rectus", "hamstrings_hinge", "glutes_max", "delts_side", "back_upper"] },
  { key: "chest", title: "Chest", subtitle: "Upper · middle · lower", phrase: "chest", name: "Chest", parts: CHEST },
  { key: "back", title: "Back", subtitle: "Lats · upper back · traps", phrase: "back", name: "Back", parts: BACK },
  { key: "shoulders", title: "Shoulders", subtitle: "Front · side · rear", phrase: "shoulders", name: "Shoulders", parts: ["delts_front", "delts_side", "delts_rear"] },
  { key: "arms", title: "Arms", subtitle: "Biceps · triceps", phrase: "arms", name: "Arms", parts: [...BICEPS, ...TRICEPS] },
  { key: "biceps", title: "Biceps", subtitle: "Long · short · brachialis", phrase: "biceps", name: "Biceps", parts: BICEPS },
  { key: "triceps", title: "Triceps", subtitle: "Long · lateral head", phrase: "triceps", name: "Triceps", parts: TRICEPS },
  { key: "glutes", title: "Glutes", subtitle: "Max · medius", phrase: "glutes", name: "Glutes", parts: ["glutes_max", "glutes_medius"] },
  { key: "core", title: "Core", subtitle: "Abs · obliques", phrase: "core", name: "Core", parts: ["core_rectus", "core_obliques", "core_transverse"] },
];
/** Retired cards: still valid in links, saved decks, history and the daily chips, never shown in the picker. */
const LEGACY_FOCUSES: Focus[] = [
  { key: "back_bis", title: "Back & Bis", subtitle: "Lats · traps · biceps", phrase: "back and biceps", name: "Back & Bis", parts: [...BACK, ...BICEPS] },
  { key: "chest_tris", title: "Chest & Tris", subtitle: "Chest · triceps", phrase: "chest and triceps", name: "Chest & Tris", parts: [...CHEST, ...TRICEPS] },
];
const LOWER = ["quads_rectus", "quads_lateralis", "quads_medialis", "hamstrings_hinge", "hamstrings_curl", "glutes_max", "glutes_medius"];
/** Training-split parts: valid keys for a split day's workout, never in the picker or Home's row. */
const HIDDEN_FOCUSES: Focus[] = [
  { key: "upper", title: "Upper", subtitle: "Chest · back · shoulders · arms", phrase: "upper body", name: "Upper", parts: ["chest_upper", "chest_middle", "back_lats", "back_upper", "delts_side", "delts_rear", "biceps_long", "triceps_long"] },
  { key: "lower", title: "Lower", subtitle: "Quads · hamstrings · glutes", phrase: "lower body", name: "Lower", parts: LOWER },
  { key: "legs_split", title: "Legs", subtitle: "Quads · hamstrings · glutes", phrase: "legs", name: "Legs", parts: LOWER },
  { key: "quads", title: "Quads", subtitle: "Quads · glutes", phrase: "quads", name: "Quads", parts: ["quads_rectus", "quads_lateralis", "quads_medialis", "glutes_max"] },
  { key: "hamstrings", title: "Hamstrings", subtitle: "Hamstrings · glutes", phrase: "hamstrings", name: "Hamstrings", parts: ["hamstrings_hinge", "hamstrings_curl", "glutes_max", "glutes_medius"] },
  { key: "mobility", title: "Mobility", subtitle: "Gentle stretches", phrase: "whole body", name: "Mobility", parts: [] },
];
const LEGACY_AS_CARDS: Partial<Record<FocusKey, FocusKey[]>> = {
  back_bis: ["back", "biceps"], chest_tris: ["chest", "triceps"],
  upper: ["chest", "back", "shoulders", "arms"], lower: ["legs"], legs_split: ["legs"], quads: ["legs"], hamstrings: ["legs"], mobility: ["full"],
};
const FOCUS = new Map([...FOCUSES, ...LEGACY_FOCUSES, ...HIDDEN_FOCUSES].map((f) => [f.key, f]));
export const isFocusKey = (v: unknown): v is FocusKey => typeof v === "string" && FOCUS.has(v as FocusKey);

/** Any number of cards: a tap adds the card or takes it off. */
export function toggleFocus(picked: readonly FocusKey[], key: FocusKey): FocusKey[] {
  return picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key];
}

/** What the picker preselects: retired keys become their two cards, with no duplicates. */
export function pickerFocus(focus: readonly FocusKey[]): FocusKey[] {
  const out: FocusKey[] = [];
  for (const k of focus) for (const c of LEGACY_AS_CARDS[k] ?? [k]) if (!out.includes(c)) out.push(c);
  return out;
}

/** The parts of every pick, merged with no duplicates. */
export function partsForFocus(focus: readonly FocusKey[]): string[] {
  const out: string[] = [];
  for (const k of focus) for (const p of FOCUS.get(k)?.parts ?? []) if (!out.includes(p)) out.push(p);
  return out;
}

/** "A, B and C" style list. */
const listOf = (items: readonly string[], last: string) => (items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")}${last}${items[items.length - 1] ?? ""}`);

/** "Back", "Back & Biceps", "Chest, Shoulders & Triceps"; a retired "Back & Bis" pick joins others with " + ". */
export function focusTitle(focus: readonly FocusKey[]): string {
  const names = focus.map((k) => FOCUS.get(k)?.title ?? k);
  return names.some((n) => n.includes("&")) ? names.join(" + ") : listOf(names, " & ");
}
/** "back", "back and biceps", "chest, shoulders and triceps". */
export function focusPhrase(focus: readonly FocusKey[]): string {
  const phrases = focus.map((k) => FOCUS.get(k)?.phrase ?? k);
  // A phrase that is already a list ("chest, shoulders and triceps") keeps the plain "and" join.
  return phrases.some((x) => x.includes(" and ")) ? phrases.join(" and ") : listOf(phrases, " and ");
}
export function coverageLine(focus: readonly FocusKey[], coverage: Coverage): string {
  return coverage === "every" ? `Works every part of your ${focusPhrase(focus)}` : `Works the main parts of your ${focusPhrase(focus)}`;
}

/** Library equipment each setup choice allows; bodyweight is always allowed. */
export function allowedEquipment(choices: readonly MatchEquipment[]): Set<string> {
  const out = new Set<string>(["bodyweight"]);
  for (const c of choices) {
    if (c === "gym") for (const e of ["barbell", "cable", "machine", "dumbbell", "kettlebell", "band", "other"]) out.add(e);
    if (c === "dumbbells") out.add("dumbbell");
    if (c === "kettlebells") out.add("kettlebell");
    if (c === "bands") out.add("band");
  }
  return out;
}
/**
 * Tagged bodyweight or band in the library, but they need a hyperextension bench,
 * captain's chair, decline or flat bench to grip, or a pull-up bar: gym only.
 */
export const GYM_ONLY_EXERCISES: ReadonlySet<string> = new Set([
  "hyperextension-hold-bench",
  "back-extension",
  "captains-chair-knee-raise",
  "captains-chair-leg-raise",
  "decline-crunch",
  "dragon-flag",
  "band-assisted-pull-ups",
]);
/** Whether the member can do this exercise with what they picked. The one equipment check every picker uses. */
export function fitsEquipment(ex: Pick<MatchExercise, "id" | "equipment">, choices: readonly MatchEquipment[]): boolean {
  return allowedEquipment(choices).has(ex.equipment) && (choices.includes("gym") || !GYM_ONLY_EXERCISES.has(ex.id));
}
export function equipmentLabel(choices: readonly MatchEquipment[]): string {
  const picked = EQUIPMENT_CHOICES.filter((c) => choices.includes(c.key));
  if (!picked.length) return "Bodyweight";
  if (picked.some((c) => c.key === "gym")) return "Full gym";
  return picked.map((c) => c.short).join(" + ");
}

const LEVEL_RANK: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2 };
/** Difficulty must be at or below the member's level (untagged counts as beginner). */
export function levelAllows(level: MatchLevel, difficulty: string | null): boolean {
  return (LEVEL_RANK[difficulty ?? "beginner"] ?? 0) <= (LEVEL_RANK[level] ?? 0);
}
export const levelLabel = (l: MatchLevel) => LEVEL_CHOICES.find((c) => c.key === l)?.title ?? "Beginner";

export type Dose = { sets: number; reps: string; restSeconds: number; seconds?: number };
/** Sets, reps and rest from the goal; compound moves go heavier when getting stronger. */
export function doseFor(goal: MatchGoal, compound: boolean, timed: boolean): Dose {
  const base: Record<MatchGoal, { sets: number; reps: string; rest: number; secs: number }> = {
    muscle: { sets: 3, reps: "10", rest: 90, secs: 40 },
    strength: compound ? { sets: 4, reps: "5", rest: 150, secs: 30 } : { sets: 3, reps: "8", rest: 120, secs: 30 },
    fat: { sets: 3, reps: "15", rest: 30, secs: 40 },
    active: { sets: 2, reps: "12", rest: 60, secs: 30 },
  };
  const b = base[goal];
  return timed ? { sets: b.sets, reps: "", restSeconds: b.rest, seconds: b.secs } : { sets: b.sets, reps: b.reps, restSeconds: b.rest };
}
export function doseLabel(d: Pick<Dose, "sets" | "reps" | "seconds">): string {
  return d.seconds ? `${d.sets}×${d.seconds}s` : `${d.sets}×${d.reps}`;
}

export type MatchExercise = {
  id: string;
  name: string;
  equipment: string;
  category: string;
  logType: string;
  difficulty: string | null;
  variationGroup: string | null;
  parts: string[];
  custom: boolean;
  imageStart: string | null;
  imagePeak: string | null;
  imageBg: string | null;
};
export type Coverage = "every" | "main";
/** `extra` marks a split day's calf raise and abs: always last, in that order, wherever the moves are shown or started. */
export type MatchMove = { exerciseId: string; name: string; parts: string[]; dose: Dose; extra?: "calves" | "abs" };
export type MatchWorkout = {
  signature: string;
  name: string;
  focus: FocusKey[];
  minutes: MatchMinutes;
  coverage: Coverage;
  warmup: MatchMove[];
  moves: MatchMove[];
  totalSets: number;
  /** yyyy-mm-dd of the last time it was started, when it's a repeat. */
  lastDone: string | null;
};
export type MatchHistoryEntry = { signature: string; action: string; day: string };
export type BuildInput = {
  focus: FocusKey[];
  equipment: MatchEquipment[];
  level: MatchLevel;
  goal: MatchGoal;
  minutes: MatchMinutes;
  library: readonly MatchExercise[];
  history: readonly MatchHistoryEntry[];
  /** yyyy-mm-dd, the member's local today. */
  today: string;
  max?: number;
  /** Show more matches: a different mix, skipping these signatures. */
  variant?: number;
  exclude?: readonly string[];
  /** Names the workouts after this instead of the focus title (a split day's part). */
  title?: string;
};
export type BuildResult = { workouts: MatchWorkout[]; reason: string | null };

const NOT_TRAINING = /cardio|stretch/i;
const PART_MUSCLE = new Map(PARTS.map((p) => [p.key, p.muscle]));
const muscleCount = (parts: readonly string[]) => new Set(parts.map((p) => PART_MUSCLE.get(p) ?? p)).size;
/** Movement pattern wins over equipment and incidental secondary muscle tags. */
export function isCompound(ex: Pick<MatchExercise, "name" | "parts">): boolean {
  if (/curl|face[ -]?pull|raise|shrug|extension|flye?|pull[ -]?apart|scap|hang|cat[ -]?cow|superman/i.test(ex.name)) return false;
  if (/row|pull[ -]?up|chin[ -]?up|pull[ -]?down|deadlift|rack[ -]?pull|squat|press|push[ -]?up|dip|lunge|thrust|good[ -]?morning/i.test(ex.name)) return true;
  return muscleCount(ex.parts) >= 2;
}

/** Stable partition shared by building, rendering, saving and starting a match. A split day's extras (calves, abs) stay pinned to the end, whatever their names say. */
export function compoundFirst<T extends { name: string; parts: string[]; extra?: string | undefined }>(moves: readonly T[]): T[] {
  const main = moves.filter((m) => !m.extra);
  return [...main.filter(isCompound), ...main.filter((m) => !isCompound(m)), ...moves.filter((m) => m.extra)];
}

/* ------------------------------ the order of a workout ------------------------------ */

/** What the app calls the two blocks of a generated workout, wherever it shows them. */
export const WARMUP_LABEL = "Warm-up · 5 min";
export const MAIN_LABEL = "The workout · Big moves first";
/** "2 moves · 5 min" under the combined warm-up card. */
export const warmupCardLine = (count: number) => `${count} ${count === 1 ? "move" : "moves"} · 5 min`;

/** A muscle group that takes turns with the others: its parts, and names that settle a move tagged for several groups. */
type OrderGroup = { key: string; has: (part: string) => boolean; name?: RegExp };
const partOf = (...prefixes: string[]) => (part: string) => prefixes.some((p) => part.startsWith(p));
const OG = {
  chest: { key: "chest", has: partOf("chest_"), name: /bench|chest|push[ -]?up|fly|pec|crossover|dip/i },
  back: { key: "back", has: partOf("back_", "traps_"), name: /row|pull[ -]?up|chin[ -]?up|pull[ -]?down|deadlift|rack[ -]?pull|shrug|pullover|\blat\b/i },
  /** In a pull workout the rear delts train with the back. */
  backRear: { key: "back", has: partOf("back_", "traps_", "delts_rear"), name: /row|pull[ -]?up|chin[ -]?up|pull[ -]?down|deadlift|rack[ -]?pull|shrug|pullover|\blat\b|face[ -]?pull|rear/i },
  shoulders: { key: "shoulders", has: partOf("delts_"), name: /shoulder|overhead|military|arnold|lateral|front raise|upright|delt|pike|handstand/i },
  biceps: { key: "biceps", has: partOf("biceps_"), name: /curl/i },
  triceps: { key: "triceps", has: partOf("triceps_"), name: /tricep|push[ -]?down|skull|kickback|close[ -]?grip|extension/i },
  arms: { key: "arms", has: partOf("biceps_", "triceps_", "forearms_") },
  quads: { key: "quads", has: partOf("quads_"), name: /squat|leg press|lunge|step[ -]?up|leg extension/i },
  posterior: { key: "posterior", has: partOf("hamstrings_", "glutes_"), name: /deadlift|hinge|good[ -]?morning|thrust|bridge|leg curl|kickback/i },
  quadsDay: { key: "quads", has: partOf("quads_", "glutes_") },
  hamstringsDay: { key: "hamstrings", has: partOf("hamstrings_", "glutes_") },
  glutes: { key: "glutes", has: partOf("glutes_") },
  core: { key: "core", has: partOf("core_") },
  legsAll: { key: "legs", has: partOf("quads_", "hamstrings_", "glutes_", "adductors_"), name: /squat|leg press|lunge|deadlift|thrust|bridge|leg curl|leg extension/i },
  pushUpper: { key: "push", has: (p: string) => p.startsWith("chest_") || p === "delts_front" || p === "delts_side" || p.startsWith("triceps_"), name: /press|push[ -]?up|dip|fly|raise|extension|push[ -]?down/i },
  pullUpper: { key: "pull", has: (p: string) => p.startsWith("back_") || p.startsWith("traps_") || p === "delts_rear" || p.startsWith("biceps_"), name: /row|pull|chin|curl|shrug|deadlift/i },
} satisfies Record<string, OrderGroup>;
/** The groups each pick alternates between, leader first. One group means one muscle: no taking turns. */
const ORDER_GROUPS: Record<FocusKey, OrderGroup[]> = {
  push: [OG.chest, OG.shoulders, OG.triceps], pull: [OG.backRear, OG.biceps], legs: [OG.quads, OG.posterior], legs_split: [OG.quads, OG.posterior], lower: [OG.quads, OG.posterior],
  full: [OG.legsAll, OG.pushUpper, OG.pullUpper], upper: [OG.pushUpper, OG.pullUpper],
  chest: [OG.chest], back: [OG.back], shoulders: [OG.shoulders], arms: [OG.arms], biceps: [OG.biceps], triceps: [OG.triceps], glutes: [OG.glutes], core: [OG.core],
  back_bis: [OG.back, OG.biceps], chest_tris: [OG.chest, OG.triceps], quads: [OG.quadsDay], hamstrings: [OG.hamstringsDay], mobility: [],
};
const allParts = (parts: readonly string[], prefix: string) => parts.length > 0 && parts.every((p) => p.startsWith(prefix));

/** The group a move trains most; a tie goes to the group its name says, then to the earlier group. -1 when it fits none. */
function groupOf(move: { name: string; parts: readonly string[] }, groups: readonly OrderGroup[]): number {
  const hits = groups.map((g) => move.parts.filter((p) => g.has(p)).length);
  const top = Math.max(0, ...hits);
  const named = groups.map((g) => !!g.name?.test(move.name));
  if (top === 0) return named.indexOf(true);
  const tied = hits.map((h, i) => (h === top ? i : -1)).filter((i) => i >= 0);
  return tied.find((i) => named[i]) ?? tied[0] ?? -1;
}

/** The groups a pick alternates between, leader first (none for Mobility). */
function orderGroups(focus: readonly FocusKey[]): OrderGroup[] {
  const groups: OrderGroup[] = [];
  for (const k of focus) for (const g of ORDER_GROUPS[k] ?? []) if (!groups.some((x) => x.key === g.key)) groups.push(g);
  return focus.includes("mobility") ? [] : groups;
}
/** Which of the pick's groups a move takes its turn with ("chest", "back"); null when it fits none. */
export function moveGroup(move: { name: string; parts: readonly string[] }, focus: readonly FocusKey[]): string | null {
  const groups = orderGroups(focus);
  return groups[groupOf(move, groups)]?.key ?? null;
}

/** Takes one move from each queue in turn, starting at `from`; a queue that runs out is skipped. */
function takeTurns<T>(queues: T[][], from: number): { out: T[]; last: number } {
  const out: T[] = [];
  let last = -1;
  let i = from;
  let left = queues.reduce((n, q) => n + q.length, 0);
  while (left > 0) {
    const next = queues[i % queues.length]?.shift();
    if (next !== undefined) { out.push(next); last = i % queues.length; left--; }
    i++;
  }
  return { out, last };
}

/**
 * The order a generated workout is shown, started, saved and counted in, the
 * same everywhere. Big lifts first, then the small isolation moves; inside
 * each, the pick's muscle groups take turns (the first one named leads) so one
 * rests while the other works. A one-muscle pick has no turns: its own big
 * lifts, borrowed big lifts, then the small moves. Plain calf and abs moves go
 * after everything else, and a split day's extras (calves, then abs) stay last.
 * Mobility keeps the order it always had. Pure and stable: the same moves give the same order,
 * and ordering twice changes nothing.
 */
export function orderMoves<T extends { name: string; parts: string[]; extra?: string | undefined }>(moves: readonly T[], focus: readonly FocusKey[]): T[] {
  const groups = orderGroups(focus);
  // Mobility (and anything without a muscle group) keeps the order it has always had.
  if (!groups.length) return compoundFirst(moves);
  const extras = moves.filter((m) => m.extra);
  const plain = moves.filter((m) => !m.extra);
  // A calf raise or an abs move among other lifts waits until the end; a core-only or calves-only workout has nothing to wait for.
  const isTail = (m: T) => (allParts(m.parts, "calves_") && !groups.some((g) => g.has("calves_gastroc"))) || (allParts(m.parts, "core_") && !groups.some((g) => g.key === "core" && groups.length === 1));
  const tailAll = plain.every(isTail);
  const main = tailAll ? plain : plain.filter((m) => !isTail(m));
  const tail = tailAll ? [] : [...plain.filter((m) => allParts(m.parts, "calves_") && isTail(m)), ...plain.filter((m) => !allParts(m.parts, "calves_") && isTail(m))];
  // One queue per group, plus one for moves that fit none (borrowed from a neighbor).
  const slot = (m: T) => { const g = groupOf(m, groups); return g < 0 ? groups.length : g; };
  const queuesOf = (list: T[]) => { const q: T[][] = Array.from({ length: groups.length + 1 }, () => []); for (const m of list) q[slot(m)]!.push(m); return q; };
  const bigMoves = main.filter(isCompound);
  const smallMoves = main.filter((m) => !isCompound(m));
  // One muscle: its own lifts lead, borrowed ones follow.
  if (groups.length === 1) return [...queuesOf(bigMoves).flat(), ...queuesOf(smallMoves).flat(), ...tail, ...extras];
  const big = takeTurns(queuesOf(bigMoves), 0);
  const small = takeTurns(queuesOf(smallMoves), big.last + 1);
  return [...big.out, ...small.out, ...tail, ...extras];
}

/** Only explicitly light mobility/activation patterns, never main lifts. */
export function isMatchWarmup(ex: Pick<MatchExercise, "name" | "equipment" | "difficulty">): boolean {
  return (ex.equipment === "bodyweight" || ex.equipment === "band")
    && (ex.difficulty ?? "beginner") === "beginner"
    && /cat[ -]?cow|pull[ -]?apart|superman|scapular[ -]?pull|scap[ -]?pull|(?:light|dead|passive|active)[ -]?hang|arm[ -]?circle|shoulder[ -]?circle|hip[ -]?circle|bird[ -]?dog|glute[ -]?activation/i.test(ex.name);
}

type WarmupArea = "upper" | "lower" | "full";
/** The approved no-equipment warm-ups. `areas` keeps the pick tied to what the workout trains. */
export const NO_EQUIPMENT_WARMUPS: readonly { id: string; areas: readonly WarmupArea[] }[] = [
  { id: "inchworm", areas: ["upper", "full"] },
  { id: "cat-cow", areas: ["upper"] },
  { id: "leg-swing-front-to-back", areas: ["lower"] },
  { id: "lateral-leg-swing", areas: ["lower"] },
  { id: "worlds-greatest-stretch", areas: ["full"] },
  { id: "jumping-jacks", areas: ["full"] },
];
const UPPER_WARMUP_FOCUS: ReadonlySet<FocusKey> = new Set(["upper", "push", "pull", "chest", "back", "shoulders", "arms", "biceps", "triceps", "back_bis", "chest_tris"]);
const LOWER_WARMUP_FOCUS: ReadonlySet<FocusKey> = new Set(["lower", "legs", "legs_split", "glutes", "quads", "hamstrings"]);

/** Moves the builder may use for these parts with this setup. */
export function candidatesFor(input: Pick<BuildInput, "equipment" | "level" | "library">, target: readonly string[]): MatchExercise[] {
  const want = new Set(target);
  return input.library.filter(
    (e) => !e.custom && e.parts.length > 0 && !NOT_TRAINING.test(e.category) && fitsEquipment(e, input.equipment) && levelAllows(input.level, e.difficulty) && e.parts.some((p) => want.has(p)),
  );
}

/** Seeded random (mulberry32), so a deck is the same for the same inputs. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const WARMUP_FALLBACK_SEED = 0x6f3a2c19;
function warmupArea(focus: readonly FocusKey[]): WarmupArea {
  const upper = focus.some((k) => UPPER_WARMUP_FOCUS.has(k));
  const lower = focus.some((k) => LOWER_WARMUP_FOCUS.has(k));
  if (focus.includes("full") || focus.includes("core") || (upper && lower)) return "full";
  return upper ? "upper" : lower ? "lower" : "full";
}

/** Fill only an empty warm-up, using a separate random stream from the workout picks. */
function noEquipmentWarmups(
  input: Pick<BuildInput, "focus" | "equipment" | "level" | "library">,
  seed: number,
  exclude: readonly string[],
): MatchMove[] {
  const byId = new Map(input.library.map((e) => [e.id, e]));
  const excluded = new Set(exclude);
  const area = warmupArea(input.focus);
  const preferred = NO_EQUIPMENT_WARMUPS.filter((w) => w.areas.includes(area));
  // If a library is missing one preferred move, another approved move can fill its place.
  const ordered = [...preferred, ...NO_EQUIPMENT_WARMUPS.filter((w) => !preferred.includes(w))];
  const rand = rng(seed ^ WARMUP_FALLBACK_SEED);
  const candidates: { e: MatchExercise; preferred: boolean; r: number }[] = [];
  for (const w of ordered) {
    const e = byId.get(w.id);
    if (!e || e.custom || excluded.has(e.id) || !fitsEquipment(e, input.equipment) || !levelAllows(input.level, e.difficulty)) continue;
    candidates.push({ e, preferred: preferred.includes(w), r: rand() });
  }
  return candidates
    .sort((a, b) => Number(b.preferred) - Number(a.preferred) || b.r - a.r || a.e.id.localeCompare(b.e.id))
    .slice(0, 2)
    .map(({ e }) => ({
      exerciseId: e.id,
      name: e.name,
      parts: [],
      dose: e.logType === "timed" ? { sets: 1, reps: "", restSeconds: 15, seconds: 30 } : { sets: 1, reps: "10", restSeconds: 15 },
    }));
}

function withWarmupFallback(
  workout: MatchWorkout,
  input: Pick<BuildInput, "equipment" | "level" | "library">,
  seed: number,
): MatchWorkout {
  if (workout.warmup.length || workout.focus.includes("mobility")) return workout;
  const warmup = noEquipmentWarmups({ focus: workout.focus, ...input }, seed, workout.moves.map((m) => m.exerciseId));
  return warmup.length ? { ...workout, warmup } : workout;
}

/** Fewest exercises a greedy pick needs to cover every target part (Infinity when it can't). */
export function exercisesToCoverAll(target: readonly string[], pool: readonly MatchExercise[]): number {
  const left = new Set(target);
  let n = 0;
  while (left.size) {
    let best = 0;
    let pick: MatchExercise | null = null;
    for (const e of pool) {
      const g = e.parts.filter((p) => left.has(p)).length;
      if (g > best) { best = g; pick = e; }
    }
    if (!pick) return Infinity;
    for (const p of pick.parts) left.delete(p);
    n++;
  }
  return n;
}

/** Soft note under the time options when the time can't cover every part; null when it can (or never could). */
export function timeNote(input: Pick<BuildInput, "focus" | "equipment" | "level" | "library">, minutes: MatchMinutes): string | null {
  const target = partsForFocus(input.focus);
  const need = exercisesToCoverAll(target, candidatesFor(input, target));
  if (!Number.isFinite(need) || need <= EXERCISE_COUNT[minutes]) return null;
  const enough = TIME_CHOICES.find((t) => EXERCISE_COUNT[t.key] >= need);
  if (!enough) return `Even 60+ min works the main parts of your ${focusPhrase(input.focus)}.`;
  return `Pick ${enough.key} min or more to hit every part of your ${focusPhrase(input.focus)}.`;
}

/** Full gym favors its standard tools; home-tool setups keep their existing ranking. */
export function gymEquipmentScore(ex: Pick<MatchExercise, "equipment" | "name">, equipment: readonly MatchEquipment[] | null): number {
  if (!equipment?.includes("gym")) return 0;
  if (ex.equipment === "bodyweight" && /pull[ -]?up|chin[ -]?up|dip|push[ -]?up/i.test(ex.name)) return 0;
  if (["barbell", "dumbbell", "cable", "machine"].includes(ex.equipment)) return 25;
  if (["kettlebell", "band", "other", "trx", "suspension"].includes(ex.equipment) || /\btrx\b|suspension/i.test(ex.name)) return -40;
  return 0;
}

type Built = { moves: MatchExercise[]; coverage: Coverage };
const BICEPS_HEADS = new Set(["biceps_long", "biceps_short", "biceps_brachialis"]);
function buildOne(target: readonly string[], pool: readonly MatchExercise[], count: number, rand: () => number, usage: Map<string, number>, equipment: readonly MatchEquipment[]): Built {
  const left = new Set(target);
  const chosen: MatchExercise[] = [];
  const groups = new Set<string>();
  // A niche move is eligible only for a target part no staple/common move in this setup can cover.
  const ordinaryParts = new Set(pool.filter((e) => exercisePopularity(e.id) !== "niche").flatMap((e) => e.parts));
  const nicheOnlyParts = new Set(target.filter((p) => !ordinaryParts.has(p) && pool.some((e) => exercisePopularity(e.id) === "niche" && e.parts.includes(p))));
  const standardParts = new Set(pool.filter((e) => gymEquipmentScore(e, equipment) === 25 && exercisePopularity(e.id) !== "niche").flatMap((e) => e.parts));
  const gymOnlyParts = new Set(equipment.includes("gym") ? target.filter((p) => !standardParts.has(p)) : []);
  const directCurl = (e: MatchExercise) => e.parts.includes("biceps_brachialis") && /curl/i.test(e.name) && /hammer|reverse|cross[ -]?body|zottman/i.test(e.name);
  // Preserve a direct brachialis curl even when only an alternate tool offers that grip at this level.
  const standardBrachialisCurl = pool.some((e) => directCurl(e) && gymEquipmentScore(e, equipment) === 25 && exercisePopularity(e.id) !== "niche");
  const preference = (e: MatchExercise) => exercisePopularityScore(e.id) + gymEquipmentScore(e, equipment);
  const usable = (e: MatchExercise, requiredHeads = false) => !chosen.includes(e) && (
    !(e.variationGroup && groups.has(e.variationGroup))
    // Distinct curls may share a variation group when each is needed for a different biceps head.
    || (requiredHeads && e.parts.some((p) => BICEPS_HEADS.has(p) && left.has(p)))
  ) && (exercisePopularity(e.id) !== "niche" || e.parts.some((p) => left.has(p) && nicheOnlyParts.has(p))) && (gymEquipmentScore(e, equipment) !== -40 || e.parts.some((p) => left.has(p) && gymOnlyParts.has(p)) || (left.has("biceps_brachialis") && directCurl(e) && !standardBrachialisCurl));
  const take = (e: MatchExercise) => {
    chosen.push(e);
    if (e.variationGroup) groups.add(e.variationGroup);
    for (const p of e.parts) left.delete(p);
  };
  // Reserve a grip-specific brachialis curl before a regular curl claims the shared variation group.
  if (count > 0 && left.has("biceps_brachialis")) {
    let best = -Infinity;
    let pick: MatchExercise | null = null;
    for (const e of pool) {
      if (!usable(e) || !directCurl(e)) continue;
      const score = e.parts.filter((p) => left.has(p)).length * 20 + preference(e) - (usage.get(e.id) ?? 0) * 18 + rand() * 40;
      if (score > best) { best = score; pick = e; }
    }
    if (pick) take(pick);
  }
  // Biceps heads are requirements, not parts the back/triceps greed may leave until too late.
  while (chosen.length < count && [...BICEPS_HEADS].some((p) => target.includes(p) && left.has(p))) {
    let best = -Infinity;
    let pick: MatchExercise | null = null;
    for (const e of pool) {
      if (!usable(e, true)) continue;
      const heads = e.parts.filter((p) => BICEPS_HEADS.has(p) && left.has(p));
      if (!heads.length) continue;
      // A hammer/reverse/cross-body curl must win over a reverse-grip back move for brachialis.
      const directBrachialis = heads.includes("biceps_brachialis") && /curl/i.test(e.name) ? 80 : 0;
      const gain = e.parts.filter((p) => left.has(p)).length;
      const score = heads.length * 200 + directBrachialis + gain * 20 + preference(e) + (isCompound(e) ? 12 : 0) - (usage.get(e.id) ?? 0) * 18 + rand() * 40;
      if (score > best) { best = score; pick = e; }
    }
    if (!pick) break;
    take(pick);
  }
  // Coverage still wins: reserve parts for which this equipment/level has no staple/common option.
  while (chosen.length < count && [...new Set([...nicheOnlyParts, ...gymOnlyParts])].some((p) => left.has(p))) {
    let best = -Infinity;
    let pick: MatchExercise | null = null;
    for (const e of pool) {
      if (!usable(e)) continue;
      const uniqueGain = e.parts.filter((p) => (nicheOnlyParts.has(p) || gymOnlyParts.has(p)) && left.has(p)).length;
      if (!uniqueGain) continue;
      const gain = e.parts.filter((p) => left.has(p)).length;
      const score = uniqueGain * 1000 + gain * 20 + preference(e) + (isCompound(e) ? 12 : 0) - (usage.get(e.id) ?? 0) * 18 + rand() * 40;
      if (score > best) { best = score; pick = e; }
    }
    if (!pick) break;
    take(pick);
  }
  while (chosen.length < count && left.size) {
    let best = -Infinity;
    let pick: MatchExercise | null = null;
    for (const e of pool) {
      if (!usable(e)) continue;
      const gain = e.parts.filter((p) => left.has(p)).length;
      if (!gain) continue;
      const score = gain * 100 + preference(e) + (isCompound(e) ? 12 : 0) - (usage.get(e.id) ?? 0) * 18 + rand() * 40;
      if (score > best) { best = score; pick = e; }
    }
    if (!pick) break;
    take(pick);
  }
  const want = new Set(target);
  const load = (p: string) => chosen.filter((c) => c.parts.includes(p)).length;
  while (chosen.length < count) {
    let best = -Infinity;
    let pick: MatchExercise | null = null;
    for (const e of pool) {
      if (!usable(e)) continue;
      const hits = e.parts.filter((p) => want.has(p));
      if (!hits.length || hits.some((p) => load(p) >= 2)) continue;
      const score = preference(e) + (isCompound(e) ? 12 : 0) - (usage.get(e.id) ?? 0) * 18 + rand() * 40;
      if (score > best) { best = score; pick = e; }
    }
    // Keep the time's exercise count when only the two-hits-per-part preference is exhausted.
    if (!pick) {
      for (const e of pool) {
        if (!usable(e)) continue;
        const hits = e.parts.filter((p) => want.has(p));
        if (!hits.length) continue;
        const loadPenalty = hits.reduce((sum, p) => sum + load(p), 0) * 10;
        const score = preference(e) + (isCompound(e) ? 12 : 0) - loadPenalty - (usage.get(e.id) ?? 0) * 18 + rand() * 40;
        if (score > best) { best = score; pick = e; }
      }
    }
    if (!pick) break;
    take(pick);
  }
  const ordered = compoundFirst(chosen);
  return { moves: ordered, coverage: left.size ? "main" : "every" };
}

/* ------------------------------ hip thrust or glute bridge on glute days ------------------------------ */

/** A hip thrust or glute bridge done for reps. A hold, or a chest press done from a bridge, is not one. */
export function isGluteThrust(ex: Pick<MatchExercise, "name" | "logType">): boolean {
  return /hip[ -]?thrust|glute[ -]?bridge/i.test(ex.name) && !/hold|press/i.test(ex.name) && ex.logType !== "timed";
}
/** Most loaded first. */
const THRUST_TIERS: string[][] = [["barbell", "machine", "cable"], ["dumbbell"], ["kettlebell"], ["band"], ["bodyweight"]];
const thrustTier = (e: MatchExercise) => { const i = THRUST_TIERS.findIndex((t) => t.includes(e.equipment)); return i < 0 ? THRUST_TIERS.length : i; };

/**
 * Glute work always has a hip thrust or glute bridge. A workout that has one is returned as it
 * is; otherwise one takes the place of a main move, so the count stays the same. The move that
 * goes is, in this order, one whose glute part is still covered without it, not an abs or calf
 * move, one that takes the fewest other parts with it, an isolation move, then the last one.
 * `keep` is the one the workout had before it was shortened; it comes back instead of a new pick.
 */
function withGluteThrust(
  input: Pick<BuildInput, "equipment" | "level" | "library">, moves: MatchExercise[], target: readonly string[], rand: () => number, keep?: MatchExercise,
): MatchExercise[] {
  if (!moves.length || moves.some(isGluteThrust)) return moves;
  const fits = keep ? [keep] : candidatesFor(input, ["glutes_max", "glutes_medius"]).filter(isGluteThrust);
  const usual = fits.filter((e) => gymEquipmentScore(e, input.equipment) !== -40);
  const tiers = [...new Set((usual.length ? usual : fits).map(thrustTier))].sort((a, b) => a - b);
  // The most loaded kind they own usually wins; the next one down gets a turn now and then.
  const options = (usual.length ? usual : fits).map((e) => ({ e, score: rand() * 40 - tiers.indexOf(thrustTier(e)) * 20 }));
  let best: { cost: number[]; out: MatchExercise[] } | null = null;
  for (const { e, score } of options) {
    moves.forEach((gone, i) => {
      const rest = moves.filter((_, k) => k !== i);
      if (e.variationGroup && rest.some((m) => m.variationGroup === e.variationGroup)) return;
      const covered = new Set([...rest, e].flatMap((m) => m.parts));
      const lost = gone.parts.filter((p) => target.includes(p) && !covered.has(p));
      const cost = [
        lost.filter((p) => p.startsWith("glutes_")).length,
        Number(allParts(gone.parts, "core_") || allParts(gone.parts, "calves_")),
        lost.length,
        Number(isCompound(gone)),
        -score,
        -i,
      ];
      const diff = best ? cost.map((c, k) => c - (best?.cost[k] ?? 0)).find((d) => d !== 0) ?? 0 : -1;
      if (diff < 0) best = { cost, out: compoundFirst([...rest, e]) };
    });
  }
  return (best as { out: MatchExercise[] } | null)?.out ?? moves;
}

/** Its own random stream, so nothing else about a workout moves. */
const THRUST_SEED = 0x3d4d51cb;
function withThrust(input: Pick<BuildInput, "equipment" | "level" | "library">, built: Built, target: readonly string[], rand: () => number): Built {
  const moves = withGluteThrust(input, built.moves, target, rand);
  if (moves === built.moves) return built;
  const covered = new Set(moves.flatMap((m) => m.parts));
  return { moves, coverage: target.every((p) => covered.has(p)) ? "every" : "main" };
}

const WORDS: Record<MatchGoal, string[]> = {
  muscle: ["Builder", "Pump", "Volume", "Sculpt", "Shape", "Growth"],
  strength: ["Strength", "Power", "Heavy Day", "Foundations", "Iron", "Base"],
  fat: ["Burner", "Circuit", "Sweat", "Blitz", "Express", "Torch"],
  active: ["Flow", "Mover", "Reset", "Tune-Up", "Daily", "Easy Day"],
};
const PATTERNS: [RegExp, string][] = [
  [/curl/i, "Curl"], [/row/i, "Row"], [/squat/i, "Squat"], [/deadlift|hinge|good morning/i, "Hinge"],
  [/press/i, "Press"], [/pull-?up|pulldown|chin/i, "Pull-Up"], [/lunge|split/i, "Lunge"], [/thrust|bridge/i, "Thrust"], [/raise/i, "Raise"], [/fly|flye/i, "Fly"],
];
/** "Back & Bis Builder", "Pull & Curl"; never repeats a name already used. */
export function workoutName(base: string, goal: MatchGoal, lead: string | undefined, index: number, used: ReadonlySet<string>): string {
  const words = WORDS[goal];
  const pattern = lead ? PATTERNS.find(([re]) => re.test(lead))?.[1] : undefined;
  const tries: string[] = [];
  // Only a single pick gets "Pull & Curl"; a joined title already carries an "&".
  if (index % 2 === 1 && pattern && !base.includes("&")) tries.push(`${base} & ${pattern}`);
  for (let i = 0; i < words.length; i++) tries.push(`${base} ${words[(index + i) % words.length]}`);
  if (pattern) tries.push(`${base} ${pattern} ${words[index % words.length]}`);
  for (const t of tries) if (!used.has(t)) return t;
  let n = 2;
  while (used.has(`${base} ${words[0]} ${n}`)) n++;
  return `${base} ${words[0]} ${n}`;
}

export const signatureOf = (ids: readonly string[]) => [...ids].sort().join(",");
/** Shared exercises between two workouts. */
export function overlap(a: readonly string[], b: readonly string[]): number {
  const s = new Set(a);
  return b.filter((x) => s.has(x)).length;
}
const tooSimilar = (a: readonly string[], b: readonly string[]) => overlap(a, b) > Math.floor(Math.max(a.length, b.length) / 2);

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** Up to 12 distinct, complete workouts for today's focus. */
export function buildMatches(input: BuildInput): BuildResult {
  return buildDeck(input, input.focus.includes("glutes"));
}

/** `thrust` gives every workout a hip thrust or glute bridge; a split day adds its own once its extras are in. */
function buildDeck(input: BuildInput, thrust: boolean): BuildResult {
  const max = input.max ?? 12;
  const target = partsForFocus(input.focus);
  const pool = candidatesFor(input, target);
  const count = EXERCISE_COUNT[input.minutes];
  const minMoves = Math.min(count, 3);
  if (pool.length < minMoves) return { workouts: [], reason: "There aren't enough moves for this equipment and level yet." };

  const recent = input.history.filter((h) => daysBetween(h.day, input.today) <= 14);
  const seen = new Set(recent.map((h) => h.signature));
  const usage = new Map<string, number>();
  for (const h of recent) for (const id of h.signature.split(",")) usage.set(id, (usage.get(id) ?? 0) + 0.5);
  const lastStart = new Map<string, string>();
  for (const h of input.history) if (h.action === "start" && (!lastStart.has(h.signature) || h.day > lastStart.get(h.signature)!)) lastStart.set(h.signature, h.day);

  const warmPool = input.library.filter((e) => !e.custom && e.parts.length > 0 && isMatchWarmup(e) && fitsEquipment(e, input.equipment) && !/cardio/i.test(e.category) && e.parts.some((p) => target.includes(p)));
  const base = input.title ?? focusTitle(input.focus);
  const accepted: { ids: string[]; built: Built }[] = [];
  const seed0 = input.today.split("-").reduce((a, n) => a * 31 + Number(n), 7) + input.focus.join("").length * 97 + (input.variant ?? 0) * 104729;
  const excluded = new Set(input.exclude ?? []);
  for (let attempt = 0; attempt < max * 8 && accepted.length < max; attempt++) {
    let built = buildOne(target, pool, count, rng(seed0 + attempt * 7919), usage, input.equipment);
    if (built.moves.length < minMoves) continue;
    if (thrust) built = withThrust(input, built, target, rng((seed0 + attempt * 7919) ^ THRUST_SEED));
    const ids = built.moves.map((m) => m.id);
    if (excluded.has(signatureOf(ids))) continue;
    if (accepted.some((a) => tooSimilar(a.ids, ids))) {
      for (const id of ids) usage.set(id, (usage.get(id) ?? 0) + 0.25);
      continue;
    }
    accepted.push({ ids, built });
    for (const id of ids) usage.set(id, (usage.get(id) ?? 0) + 1);
  }

  const used = new Set<string>();
  const workouts: MatchWorkout[] = accepted.map((a, i) => {
    const rand = rng(seed0 + i * 131);
    const warm = warmPool.filter((e) => !a.ids.includes(e.id)).map((e) => ({ e, r: exercisePopularityScore(e.id) + gymEquipmentScore(e, input.equipment) + rand() })).sort((x, y) => y.r - x.r).slice(0, 2).map(({ e }) => e);
    const moves: MatchMove[] = a.built.moves.map((e) => ({ exerciseId: e.id, name: e.name, parts: e.parts.filter((p) => target.includes(p)), dose: doseFor(input.goal, isCompound(e), e.logType === "timed") }));
    const name = workoutName(base, input.goal, a.built.moves[0]?.name, i, used);
    used.add(name);
    const signature = signatureOf(a.ids);
    const workout: MatchWorkout = {
      signature,
      name,
      focus: [...input.focus],
      minutes: input.minutes,
      coverage: a.built.coverage,
      warmup: warm.map((e) => ({ exerciseId: e.id, name: e.name, parts: e.parts.filter((p) => target.includes(p)), dose: e.logType === "timed" ? { sets: 1, reps: "", restSeconds: 15, seconds: 30 } : { sets: 1, reps: "10", restSeconds: 15 } })),
      moves,
      totalSets: moves.reduce((s, m) => s + m.dose.sets, 0),
      lastDone: lastStart.get(signature) ?? null,
    };
    return withWarmupFallback(workout, input, seed0 + i * 131);
  });
  // Seen in the last two weeks: move to the back, keeping order otherwise.
  workouts.sort((a, b) => Number(seen.has(a.signature)) - Number(seen.has(b.signature)));
  const reason = workouts.length >= max ? null : pool.length < count * 2 ? "There aren't many moves for this equipment and level yet, so the same moves keep coming up." : "Every other mix would repeat more than half of a workout you already have.";
  return { workouts, reason };
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** Pill over the grid: "✦ New for you", or "You did this last Tuesday" / "today" / "yesterday" for a repeat. */
export function repeatPill(lastDone: string | null, today: string): string {
  if (!lastDone) return "✦ New for you";
  const d = daysBetween(lastDone, today);
  if (d <= 0) return "You did this today";
  if (d === 1) return "You did this yesterday";
  if (d < 14) return `You did this last ${WEEKDAYS[new Date(`${lastDone}T12:00:00Z`).getUTCDay()]}`;
  return "You did this before";
}

const QUALIFY = new Set(["biceps", "triceps", "forearms", "quads", "hamstrings", "calves"]);
/** "Long head" reads as "Biceps long head"; parts that name themselves stay as they are. */
export function partName(p: Part): string {
  const m = muscleLabel(p.muscle);
  return QUALIFY.has(p.muscle) && !p.label.toLowerCase().includes(m.toLowerCase().slice(0, 4)) ? `${m} ${p.label.toLowerCase()}` : p.label;
}

/** Part labels a move covers, in muscle-parts order: "Lats · Biceps long head". */
export function partsText(parts: readonly string[]): string {
  return PARTS.filter((p) => parts.includes(p.key)).map(partName).join(" · ");
}

/**
 * Swap it for, on one of your own workouts: moves that train the same part(s)
 * and fit your equipment. Moves covering every part come first; with fewer
 * than 3 of those, moves sharing one part fill in.
 */
export function matchSwapOptions<T extends MatchExercise>(ex: Pick<MatchExercise, "id" | "parts" | "variationGroup">, library: readonly T[], equipment: readonly MatchEquipment[] | null, exclude: readonly string[] = [], limit = 10): T[] {
  if (!ex.parts.length) return [];
  const skip = new Set([ex.id, ...exclude]);
  const shared = (o: T) => o.parts.filter((p) => ex.parts.includes(p)).length;
  const pool = library.filter((o) => !skip.has(o.id) && !o.custom && o.parts.length > 0 && !NOT_TRAINING.test(o.category) && (!equipment || fitsEquipment(o, equipment)) && shared(o) > 0);
  const all = pool.filter((o) => shared(o) === ex.parts.length);
  const list = all.length >= 3 ? all : pool;
  return [...list].sort((a, b) => shared(b) - shared(a) || (exercisePopularityScore(b.id) + gymEquipmentScore(b, equipment)) - (exercisePopularityScore(a.id) + gymEquipmentScore(a, equipment)) || Number(b.variationGroup === ex.variationGroup) - Number(a.variationGroup === ex.variationGroup) || a.name.localeCompare(b.name)).slice(0, limit);
}

/** "✓ Also works your lats and biceps long head". */
export function alsoWorksLine(parts: readonly string[]): string | null {
  const labels = PARTS.filter((p) => parts.includes(p.key)).map((p) => partName(p).toLowerCase());
  if (!labels.length) return null;
  const text = labels.length === 1 ? labels[0]! : `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
  return `Also works your ${text}`;
}

type SavedItem = { exerciseId: string; sets: number; reps?: string; restSeconds?: number; seconds?: number; tip?: string; circuit?: import("./workout-circuit").Circuit };
/** Replaces the first `fromId` in a saved workout with `to`, keeping sets and rest; timed/reps switch sensibly. */
export function swapInWorkout(items: readonly SavedItem[], fromId: string, to: { id: string; logType: string }): SavedItem[] {
  const i = items.findIndex((x) => x.exerciseId === fromId);
  if (i < 0) return [...items];
  const old = items[i]!;
  const next: SavedItem = { exerciseId: to.id, sets: old.sets };
  if (old.restSeconds != null) next.restSeconds = old.restSeconds;
  if (old.circuit) next.circuit = old.circuit;
  if (to.logType === "timed") next.seconds = old.seconds ?? 30;
  else next.reps = old.reps || "10";
  return items.map((x, k) => (k === i ? next : x));
}

/* ------------------------------ training splits ------------------------------ */

/** The focus that builds each split part; the part name is the title. */
export const SPLIT_PART_FOCUS: Record<SplitPart, FocusKey[]> = {
  "Full Body": ["full"], Upper: ["upper"], Lower: ["lower"], Legs: ["legs_split"], Push: ["push"], Pull: ["pull"], Glutes: ["glutes"],
  Quads: ["quads"], Hamstrings: ["hamstrings"], "Chest & Back": ["chest", "back"], "Shoulders & Arms": ["shoulders", "arms"],
  "Chest & Triceps": ["chest", "triceps"], "Back & Biceps": ["back", "biceps"], Chest: ["chest"], Back: ["back"], Shoulders: ["shoulders"],
  Arms: ["arms"], Mobility: ["mobility"],
};

export type SplitBuildInput = {
  part: SplitPart;
  abs: boolean;
  calves: boolean;
  /** Sets for the calf raise (about 12 a week across the calf days). */
  calfSets: number;
  equipment: MatchEquipment[];
  level: MatchLevel;
  goal: MatchGoal;
  minutes: MatchMinutes;
  library: readonly MatchExercise[];
  /** yyyy-mm-dd, the member's local day. */
  today: string;
  /** Member + date seed, so the same member gets the same workout all day. */
  seed: number;
};
export type SplitBuild = { focus: FocusKey[]; title: string; workout: MatchWorkout };

const isCalfPart = (p: string) => p.startsWith("calves_");
const isCorePart = (p: string) => p.startsWith("core_");
/** A standing calf raise: never seated, bent-over or a balance hold. */
export function isStandingCalfRaise(ex: Pick<MatchExercise, "name" | "logType" | "parts">): boolean {
  return /calf raise/i.test(ex.name) && !/seated|donkey|hold|hack/i.test(ex.name) && ex.logType !== "timed" && ex.parts.some(isCalfPart);
}
/** A direct abs move: trains only the core and is never sorted with the compound lifts. */
export function isAbsMove(ex: Pick<MatchExercise, "name" | "parts" | "category">): boolean {
  return ex.parts.length > 0 && ex.parts.every(isCorePart) && !NOT_TRAINING.test(ex.category) && !isCompound(ex);
}

function bestOf(pool: readonly MatchExercise[], score: (e: MatchExercise) => number): MatchExercise | null {
  let best = -Infinity;
  let pick: MatchExercise | null = null;
  for (const e of pool) {
    const v = score(e);
    if (v > best) { best = v; pick = e; }
  }
  return pick;
}

function pickCalfRaise(input: SplitBuildInput, taken: ReadonlySet<string>, rand: () => number): MatchExercise | null {
  const all = input.library.filter((e) => !e.custom && isStandingCalfRaise(e) && !taken.has(e.id));
  const fits = all.filter((e) => fitsEquipment(e, input.equipment) && levelAllows(input.level, e.difficulty) && gymEquipmentScore(e, input.equipment) !== -40);
  // The bodyweight or single-leg raise is always there, whatever the level says.
  const pool = fits.length ? fits : all.filter((e) => e.equipment === "bodyweight");
  return bestOf(pool, (e) => exercisePopularityScore(e.id) + gymEquipmentScore(e, input.equipment) + (e.equipment === "bodyweight" ? 0 : 15) + rand() * 40);
}

function pickAbs(input: SplitBuildInput, taken: ReadonlySet<string>, rand: () => number): MatchExercise[] {
  const pool = input.library.filter((e) => !e.custom && isAbsMove(e) && !taken.has(e.id) && fitsEquipment(e, input.equipment) && levelAllows(input.level, e.difficulty) && gymEquipmentScore(e, input.equipment) !== -40);
  const usual = pool.filter((e) => exercisePopularity(e.id) !== "niche");
  const from = usual.some((e) => e.parts.includes("core_rectus")) && usual.some((e) => e.parts.some((p) => p !== "core_rectus")) ? usual : pool;
  const score = (e: MatchExercise) => exercisePopularityScore(e.id) + gymEquipmentScore(e, input.equipment) + rand() * 40;
  const first = bestOf(from.filter((e) => e.parts.includes("core_rectus")), score);
  const second = bestOf(
    from.filter((e) => e !== first && e.parts.some((p) => p === "core_obliques" || p === "core_transverse") && !(e.variationGroup && e.variationGroup === first?.variationGroup)),
    (e) => score(e) + e.parts.filter((p) => !first?.parts.includes(p)).length * 30,
  );
  return [first, second].filter((e): e is MatchExercise => !!e);
}

const MOBILITY_AREAS: RegExp[] = [
  /hip|90\/90|pigeon|lizard|butterfly|frog|figure-4|low lunge|happy baby|garland|adductor|greatest stretch/i,
  /\bcat\b|child|spinal|spine|thread the needle|cobra|sphinx|lat stretch|roll down|side bend|torso twist|knee-to-chest/i,
  /hamstring|forward fold|half split|downward|pyramid|straddle/i,
  /chest|shoulder|rear delt|triceps|cow face|puppy/i,
];
const MOBILITY_MOVING = /swing|flow|rock|pedal|cat-cow|twists|switch| to /i;
const mobilityBase = (name: string) => name.toLowerCase().replace(/^banded /, "").replace(/ (flow|pose|stretch|hold|switch)$/, "");

/** A gentle stretch round: hips, back, hamstrings and chest/shoulders, two each, bodyweight (bands only if they have them). */
function buildMobility(input: SplitBuildInput): SplitBuild | null {
  const rand = rng(input.seed ^ 0x51ed270b);
  const pool = input.library
    .filter((e) => !e.custom && /stretch/i.test(e.category) && (e.equipment === "bodyweight" || e.equipment === "band") && fitsEquipment(e, input.equipment) && (e.difficulty ?? "beginner") === "beginner")
    .map((e) => ({ e, area: MOBILITY_AREAS.findIndex((re) => re.test(e.name)), r: rand() }))
    .filter((x) => x.area >= 0)
    .sort((a, b) => a.r - b.r);
  const chosen: MatchExercise[] = [];
  const bases = new Set<string>();
  const perArea = MOBILITY_AREAS.map(() => 0);
  const take = (limit: number) => {
    for (let round = 0; round < limit; round++) {
      for (let area = 0; area < MOBILITY_AREAS.length; area++) {
        if (chosen.length >= 8 || (perArea[area] ?? 0) > round) continue;
        const next = pool.find((x) => x.area === area && !chosen.includes(x.e) && !bases.has(mobilityBase(x.e.name)));
        if (!next) continue;
        chosen.push(next.e);
        bases.add(mobilityBase(next.e.name));
        perArea[area] = (perArea[area] ?? 0) + 1;
      }
    }
  };
  take(2);
  // An area short on stretches lets the others fill the round.
  if (chosen.length < 8) take(8);
  if (chosen.length < 3) return null;
  const moves: MatchMove[] = chosen.map((e) => ({ exerciseId: e.id, name: e.name, parts: [], dose: { sets: 1, reps: "", restSeconds: 10, seconds: MOBILITY_MOVING.test(e.name) ? 30 : 40 } }));
  const focus = SPLIT_PART_FOCUS.Mobility;
  return {
    focus,
    title: "Mobility",
    workout: { signature: signatureOf(chosen.map((e) => e.id)), name: "Mobility", focus: [...focus], minutes: 20, coverage: "every", warmup: [], moves, totalSets: moves.length, lastDone: null },
  };
}

/** Where a part borrows moves when its own can't fill the time, nearest first; everything ends at full body. */
const ARM_HELPERS = /push[ -]?up|dip|row|chin[ -]?up|pull[ -]?up/i;
type Neighbor = { focus: FocusKey[]; only?: (e: MatchExercise) => boolean };
const UPPER_THEN_FULL: Neighbor[] = [{ focus: ["upper"] }, { focus: ["push", "pull"] }, { focus: ["full"] }];
const PUSH_FIRST: Neighbor[] = [{ focus: ["push"] }, ...UPPER_THEN_FULL];
const PULL_FIRST: Neighbor[] = [{ focus: ["pull"] }, ...UPPER_THEN_FULL];
const LOWER_FIRST: Neighbor[] = [{ focus: ["lower"] }, { focus: ["full"] }];
const PART_NEIGHBORS: Record<SplitPart, Neighbor[]> = {
  Arms: [{ focus: ["push", "pull"], only: (e) => ARM_HELPERS.test(e.name) && e.parts.some((p) => BICEPS.includes(p) || TRICEPS.includes(p)) }, { focus: ["push", "pull"], only: (e) => ARM_HELPERS.test(e.name) }, ...UPPER_THEN_FULL],
  Chest: PUSH_FIRST, Shoulders: PUSH_FIRST, "Chest & Triceps": PUSH_FIRST, Push: UPPER_THEN_FULL,
  "Shoulders & Arms": UPPER_THEN_FULL, "Chest & Back": UPPER_THEN_FULL, Upper: [{ focus: ["push", "pull"] }, { focus: ["full"] }],
  Back: PULL_FIRST, "Back & Biceps": PULL_FIRST, Pull: UPPER_THEN_FULL,
  Lower: LOWER_FIRST, Legs: LOWER_FIRST, Quads: LOWER_FIRST, Hamstrings: LOWER_FIRST, Glutes: LOWER_FIRST,
  "Full Body": [{ focus: ["full"] }], Mobility: [],
};
/** Last resort for every part: any main-muscle move they can do. */
const ANYTHING: Neighbor = { focus: ["push", "pull", "lower"] };

/** Fills `main` up to `slots` from the part's neighbors, never above the member's level or outside their equipment. */
function topUp(input: SplitBuildInput, main: MatchMove[], slots: number, rand: () => number): MatchMove[] {
  if (main.length >= slots) return main;
  const byId = new Map(input.library.map((e) => [e.id, e]));
  const out = [...main];
  const taken = new Set(out.map((m) => m.exerciseId));
  const groups = new Set(out.map((m) => byId.get(m.exerciseId)?.variationGroup).filter((g): g is string => !!g));
  for (const n of [...PART_NEIGHBORS[input.part], ANYTHING]) {
    if (out.length >= slots) break;
    const target = partsForFocus(n.focus);
    const ranked = candidatesFor(input, target)
      .filter((e) => !isCalfPart(e.parts[0] ?? "") && !e.parts.every(isCorePart) && (!n.only || n.only(e)) && gymEquipmentScore(e, input.equipment) !== -40)
      .map((e) => ({ e, score: exercisePopularityScore(e.id) + gymEquipmentScore(e, input.equipment) + (isCompound(e) ? 12 : 0) + rand() * 40 }))
      .sort((a, b) => b.score - a.score || a.e.id.localeCompare(b.e.id));
    for (const { e } of ranked) {
      if (out.length >= slots) break;
      if (taken.has(e.id) || (e.variationGroup && groups.has(e.variationGroup))) continue;
      taken.add(e.id);
      if (e.variationGroup) groups.add(e.variationGroup);
      out.push({ exerciseId: e.id, name: e.name, parts: e.parts.filter((p) => target.includes(p)), dose: doseFor(input.goal, isCompound(e), e.logType === "timed") });
    }
  }
  return out;
}

/** The part's own workout; when the library has too few moves for a deck, whatever it has (possibly none), to be topped up. */
function splitBase(input: SplitBuildInput, focus: FocusKey[]): MatchWorkout {
  const { workouts } = buildDeck({
    focus, equipment: input.equipment, level: input.level, goal: input.goal, minutes: input.minutes, library: input.library, history: [], today: input.today, title: input.part,
  }, false);
  const picked = workouts.length ? workouts[input.seed % workouts.length] : undefined;
  if (picked) return picked;
  const target = partsForFocus(focus);
  const built = buildOne(target, candidatesFor(input, target), EXERCISE_COUNT[input.minutes], rng(input.seed), new Map(), input.equipment);
  const moves: MatchMove[] = built.moves.map((e) => ({ exerciseId: e.id, name: e.name, parts: e.parts.filter((p) => target.includes(p)), dose: doseFor(input.goal, isCompound(e), e.logType === "timed") }));
  return {
    signature: signatureOf(moves.map((m) => m.exerciseId)), name: workoutName(input.part, input.goal, moves[0]?.name, 0, new Set()), focus: [...focus], minutes: input.minutes,
    coverage: built.coverage, warmup: [], moves, totalSets: moves.reduce((n, m) => n + m.dose.sets, 0), lastDone: null,
  };
}

/**
 * A split day's workout: the part built with the member's setup, with abs
 * (two moves, last) and a standing calf raise (before the abs) taking the
 * place of the last isolation moves, so the exercise count for their time
 * stays the same. A part that can't fill the time with this equipment and
 * level is topped up from its neighbors, so a day is never empty or tiny.
 * The same member and date always give the same workout.
 */
export function buildSplitWorkout(input: SplitBuildInput): SplitBuild | null {
  if (input.part === "Mobility") return buildMobility(input);
  const focus = SPLIT_PART_FOCUS[input.part];
  const base = splitBase(input, focus);
  const count = EXERCISE_COUNT[input.minutes];

  const byId = new Map(input.library.map((e) => [e.id, e]));
  const rand = rng(input.seed ^ 0x2c1b3c6d);
  const taken = new Set(base.moves.map((m) => m.exerciseId));
  const calf = input.calves ? pickCalfRaise(input, taken, rand) : null;
  const abs = input.abs ? pickAbs(input, taken, rand) : [];
  const extras: MatchMove[] = [
    ...(calf ? [{ exerciseId: calf.id, name: calf.name, parts: calf.parts.filter(isCalfPart), dose: { ...doseFor(input.goal, false, false), sets: Math.max(1, input.calfSets) }, extra: "calves" as const }] : []),
    ...abs.map((e) => ({ exerciseId: e.id, name: e.name, parts: e.parts, dose: doseFor(input.goal, false, e.logType === "timed"), extra: "abs" as const })),
  ];

  // Make room inside the same count: the last isolation moves go first, and at least one main move always stays.
  let main = compoundFirst(base.moves);
  let over = Math.max(0, main.length + extras.length - count);
  for (let i = main.length - 1; i >= 0 && over > 0; i--) {
    if (!isCompound(main[i]!)) { main.splice(i, 1); over--; }
  }
  // Only when the workout has too few isolation moves to give up (short sessions).
  while (over > 0 && main.length > 1) { main.pop(); over--; }
  // A part short on moves borrows from its neighbors (extras are not picked twice).
  const extraIds = new Set(extras.map((m) => m.exerciseId));
  const before = main.length;
  main = compoundFirst(topUp(input, main, count - extras.length, rng(input.seed ^ 0x7f4a7c15)).filter((m) => !extraIds.has(m.exerciseId)));
  if (!main.length) return null;
  const target = partsForFocus(focus);
  let name = base.name;
  if (focus.includes("glutes")) {
    // Added last, so the rest of the day stays as it was. One lost while making room for the extras comes back.
    const exercises = main.map((m) => byId.get(m.exerciseId)).filter((e): e is MatchExercise => !!e);
    const keep = base.moves.map((m) => byId.get(m.exerciseId)).find((e): e is MatchExercise => !!e && isGluteThrust(e));
    const kept = new Map(main.map((m) => [m.exerciseId, m]));
    main = compoundFirst(withGluteThrust(input, exercises, target, rng(input.seed ^ THRUST_SEED), keep)
      .map((e) => kept.get(e.id) ?? { exerciseId: e.id, name: e.name, parts: e.parts.filter((p) => target.includes(p)), dose: doseFor(input.goal, isCompound(e), e.logType === "timed") }));
    // "Glutes & Lunge" is no name for a day whose lunge went.
    if (base.moves[0] && !main.some((m) => m.exerciseId === base.moves[0]?.exerciseId)) name = workoutName(input.part, input.goal, undefined, 0, new Set());
  }
  if (!extras.length && main.length === before && main.every((m) => taken.has(m.exerciseId))) return { focus, title: input.part, workout: withWarmupFallback(base, input, input.seed) };

  const moves = [...main, ...extras];
  const covered = new Set(main.flatMap((m) => byId.get(m.exerciseId)?.parts ?? m.parts));
  const workout: MatchWorkout = {
    ...base,
    name,
    signature: signatureOf(moves.map((m) => m.exerciseId)),
    coverage: target.every((p) => covered.has(p)) ? "every" : "main",
    warmup: base.warmup.filter((w) => !moves.some((m) => m.exerciseId === w.exerciseId)),
    moves,
    totalSets: moves.reduce((n, m) => n + m.dose.sets, 0),
  };
  return { focus, title: input.part, workout: withWarmupFallback(workout, input, input.seed) };
}
