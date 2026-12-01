/**
 * Discover search (new version): what the search text means (muscle group,
 * angle, equipment, leftover words), exercise matching and ranking, the
 * "Hit <muscle> from every angle" card, workout muscle coverage, and the
 * exercise sheet's "Round out your <muscle>" picks. Pure, no React.
 */
import { normalizeSearch } from "./discover-page";
import { ANGLES, GROUP_LABEL, angleOf, anglesOf, groupsOfExercise, muscleName, type Angle, type AngleGroup } from "./muscle-angles";

export type ExEquipment = "dumbbell" | "barbell" | "cable" | "machine" | "bodyweight" | "band" | "kettlebell" | "other";

export type Understood = {
  /** Muscle groups the text names ("arms" → biceps + triceps). */
  groups: AngleGroup[];
  /** A specific angle ("side delts"). */
  angle: Angle | null;
  /** Equipment filter; null = any. */
  equipment: ExEquipment[] | null;
  /** Words left after taking out muscle and equipment words. */
  words: string[];
};

type Hit = { groups?: AngleGroup[]; angle?: string; equipment?: ExEquipment[] };
/** Longest phrases are matched first, so "upper chest" wins over "chest". */
const PHRASES: Record<string, Hit> = {
  "six pack": { groups: ["core"] },
  "upper chest": { angle: "chest_upper" },
  "lower chest": { angle: "chest_lower" },
  "middle chest": { angle: "chest_middle" },
  "side delts": { angle: "delts_side" },
  "side delt": { angle: "delts_side" },
  "lateral delts": { angle: "delts_side" },
  "lateral delt": { angle: "delts_side" },
  "rear delts": { angle: "delts_rear" },
  "rear delt": { angle: "delts_rear" },
  "front delts": { angle: "delts_front" },
  "front delt": { angle: "delts_front" },
  "lower back": { angle: "back_lower" },
  "upper traps": { angle: "traps_upper" },
  "middle traps": { angle: "traps_middle" },
  "mid traps": { angle: "traps_middle" },
  "lower traps": { angle: "traps_lower" },
  "inner thigh": { angle: "legs_inner" },
  "inner thighs": { angle: "legs_inner" },
  "lower abs": { angle: "core_lower" },
  "upper abs": { angle: "core_upper" },
  "upper body": { groups: ["chest", "shoulders", "back", "traps", "biceps", "triceps"] },
  "lower body": { groups: ["glutes", "legs"] },
  "no equipment": { equipment: ["bodyweight"] },
  "body weight": { equipment: ["bodyweight"] },
  "resistance band": { equipment: ["band"] },
};
const WORDS: Record<string, Hit> = {
  abs: { groups: ["core"] },
  ab: { groups: ["core"] },
  core: { groups: ["core"] },
  stomach: { groups: ["core"] },
  booty: { groups: ["glutes"] },
  butt: { groups: ["glutes"] },
  bum: { groups: ["glutes"] },
  glute: { groups: ["glutes"] },
  glutes: { groups: ["glutes"] },
  pecs: { groups: ["chest"] },
  pec: { groups: ["chest"] },
  chest: { groups: ["chest"] },
  delts: { groups: ["shoulders"] },
  delt: { groups: ["shoulders"] },
  shoulder: { groups: ["shoulders"] },
  shoulders: { groups: ["shoulders"] },
  lats: { angle: "back_width" },
  lat: { angle: "back_width" },
  back: { groups: ["back"] },
  traps: { groups: ["traps"] },
  trap: { groups: ["traps"] },
  biceps: { groups: ["biceps"] },
  bicep: { groups: ["biceps"] },
  triceps: { groups: ["triceps"] },
  tricep: { groups: ["triceps"] },
  arms: { groups: ["biceps", "triceps"] },
  arm: { groups: ["biceps", "triceps"] },
  legs: { groups: ["legs"] },
  leg: { groups: ["legs"] },
  quads: { angle: "legs_quads" },
  quad: { angle: "legs_quads" },
  hamstrings: { angle: "legs_hamstrings" },
  hamstring: { angle: "legs_hamstrings" },
  hammies: { angle: "legs_hamstrings" },
  calves: { angle: "legs_calves" },
  calf: { angle: "legs_calves" },
  adductors: { angle: "legs_inner" },
  adductor: { angle: "legs_inner" },
  obliques: { angle: "core_obliques" },
  oblique: { angle: "core_obliques" },
  push: { groups: ["chest", "shoulders", "triceps"] },
  pull: { groups: ["back", "traps", "biceps"] },
  dumbbell: { equipment: ["dumbbell"] },
  dumbbells: { equipment: ["dumbbell"] },
  barbell: { equipment: ["barbell"] },
  barbells: { equipment: ["barbell"] },
  cable: { equipment: ["cable"] },
  cables: { equipment: ["cable"] },
  band: { equipment: ["band"] },
  bands: { equipment: ["band"] },
  kettlebell: { equipment: ["kettlebell"] },
  kettlebells: { equipment: ["kettlebell"] },
  machine: { equipment: ["machine"] },
  machines: { equipment: ["machine"] },
  bodyweight: { equipment: ["bodyweight"] },
  home: { equipment: ["bodyweight", "band", "dumbbell", "kettlebell"] },
};

/** Words didYouMean should know about. */
export const SEARCH_VOCABULARY: string[] = [...Object.keys(PHRASES), ...Object.keys(WORDS)];

export function understandQuery(text: string): Understood {
  let rest = ` ${normalizeSearch(text).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim()} `;
  const hits: Hit[] = [];
  for (const p of Object.keys(PHRASES).sort((x, y) => y.length - x.length)) {
    if (rest.includes(` ${p} `)) {
      hits.push(PHRASES[p]!);
      rest = rest.replace(` ${p} `, " ");
    }
  }
  const words: string[] = [];
  for (const w of rest.trim().split(" ").filter(Boolean)) {
    const h = WORDS[w];
    if (h) hits.push(h);
    else words.push(w);
  }
  const groups: AngleGroup[] = [];
  let angle: Angle | null = null;
  let equipment: ExEquipment[] | null = null;
  for (const h of hits) {
    if (h.angle && !angle) angle = angleOf(h.angle);
    for (const g of h.groups ?? []) if (!groups.includes(g)) groups.push(g);
    if (h.equipment) equipment = [...new Set([...(equipment ?? []), ...h.equipment])];
  }
  if (angle && !groups.includes(angle.group)) groups.unshift(angle.group);
  return { groups, angle, equipment, words };
}

/** The angle card shows only for one muscle group with angles and no specific angle. */
export const angleCardGroup = (u: Understood): AngleGroup | null =>
  u.groups.length === 1 && !u.angle ? u.groups[0]! : null;

export type SearchExercise = {
  id: string;
  name: string;
  primary: string[];
  equipment: string;
  imageStart: string | null;
  imagePeak?: string | null;
  difficulty: string | null;
  focus: string | null;
  category?: string;
};

const EQUIP_RANK: Record<string, number> = { bodyweight: 0, dumbbell: 0, band: 1, kettlebell: 1, cable: 2, barbell: 2, machine: 3 };
const DIFF_RANK: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2 };
/** Lower is a better pick: bodyweight/dumbbell staples, beginner, has a photo, moving (not a hold), short common name. */
export function stapleScore(e: SearchExercise): number {
  return (EQUIP_RANK[e.equipment] ?? 4) * 10 + (DIFF_RANK[e.difficulty ?? ""] ?? 1) * 3 + (e.imageStart ? 0 : 20) + (/\b(hold|iso)\b/i.test(e.name) ? 8 : 0) + Math.min(e.name.length, 40) / 40;
}
const byStaple = (x: SearchExercise, y: SearchExercise) => stapleScore(x) - stapleScore(y) || x.name.localeCompare(y.name);

export const EQUIPMENT_NAME: Record<string, string> = {
  dumbbell: "Dumbbell",
  barbell: "Barbell",
  cable: "Cable",
  machine: "Machine",
  bodyweight: "Bodyweight",
  band: "Band",
  kettlebell: "Kettlebell",
  other: "Other",
};

/** Purple muscle text on an exercise row: the angle when tagged, else its main muscle. */
export function exerciseMuscleText(e: Pick<SearchExercise, "focus" | "primary">): string {
  const f = angleOf(e.focus);
  if (f) return f.short;
  return e.primary[0] ? muscleName(e.primary[0]) : "";
}

const nameHas = (name: string, words: readonly string[]) => {
  const n = normalizeSearch(name);
  return words.length > 0 && words.every((w) => n.includes(w));
};

/** Exercises for the search: name matches first, then by muscle/angle, staples first. */
export function searchExercises<T extends SearchExercise>(lib: readonly T[], text: string, u: Understood = understandQuery(text)): T[] {
  const eqOk = (e: T) => !u.equipment || u.equipment.includes(e.equipment as ExEquipment);
  const allWords = normalizeSearch(text).split(/\s+/).filter(Boolean);
  // Equipment words narrow the list rather than having to appear in the name.
  const nameWords = allWords.filter((w) => !WORDS[w]?.equipment);
  const muscleHit = (e: T) => {
    if (u.angle) return e.focus === u.angle.key;
    if (!u.groups.length) return false;
    const gs = groupsOfExercise(e);
    return u.groups.some((g) => gs.includes(g));
  };
  const byName: T[] = [];
  const byMuscle: T[] = [];
  for (const e of lib) {
    if (!eqOk(e)) continue;
    if (nameWords.length && nameHas(e.name, nameWords)) byName.push(e);
    else if (muscleHit(e) && (!u.words.length || nameHas(e.name, u.words))) byMuscle.push(e);
    else if (!nameWords.length && u.equipment && !u.groups.length && !u.words.length) byMuscle.push(e);
  }
  const angleIdx = (e: T) => {
    const i = ANGLES.findIndex((x) => x.key === e.focus);
    return i < 0 ? 999 : i;
  };
  byName.sort(byStaple);
  byMuscle.sort((x, y) => (u.angle ? 0 : angleIdx(x) - angleIdx(y)) || byStaple(x, y));
  return [...byName, ...byMuscle];
}

export type AngleBlock<T> = { angle: Angle; exercises: T[] };
/** "Hit <muscle> from every angle": top 1-2 per angle in order; empty angles skipped. */
export function angleCard<T extends SearchExercise>(lib: readonly T[], group: AngleGroup, equipment: ExEquipment[] | null, perAngle = 2): AngleBlock<T>[] {
  return anglesOf(group)
    .map((angle) => ({
      angle,
      exercises: lib
        .filter((e) => e.focus === angle.key && (!equipment || equipment.includes(e.equipment as ExEquipment)))
        .sort(byStaple)
        .slice(0, perAngle),
    }))
    .filter((b) => b.exercises.length > 0);
}

/** Exercise sheet: one pick for each other angle, same equipment when there is one, else a bodyweight/dumbbell staple. */
export function roundOut<T extends SearchExercise>(lib: readonly T[], ex: SearchExercise): { angle: Angle; exercise: T }[] {
  const f = angleOf(ex.focus);
  if (!f) return [];
  const out: { angle: Angle; exercise: T }[] = [];
  for (const angle of anglesOf(f.group)) {
    if (angle.key === f.key) continue;
    const pool = lib.filter((e) => e.focus === angle.key && e.id !== ex.id).sort(byStaple);
    const pick = pool.find((e) => e.equipment === ex.equipment) ?? pool.find((e) => e.equipment === "bodyweight" || e.equipment === "dumbbell") ?? pool[0];
    if (pick) out.push({ angle, exercise: pick });
  }
  return out;
}

export type WorkoutExerciseTag = { focus: string | null; primary: string[] };

/** How much of a workout works a group (0-1) and which of its angles it covers. */
export function workoutMuscleMatch(tags: readonly WorkoutExerciseTag[], groups: readonly AngleGroup[], angle: Angle | null) {
  if (!tags.length) return { share: 0, covered: [] as string[] };
  const hits = tags.filter((t) => (angle ? t.focus === angle.key : groupsOfExercise(t).some((g) => groups.includes(g))));
  const covered = groups.length === 1 ? anglesOf(groups[0]!).filter((x) => tags.some((t) => t.focus === x.key)).map((x) => x.key) : [];
  return { share: hits.length / tags.length, covered };
}

/** A workout's main muscles, max 2, most exercises first ("Glutes, Hamstrings"). */
export function workoutMuscleLine(tags: readonly WorkoutExerciseTag[]): string {
  const count = new Map<string, number>();
  tags.forEach((t) => t.primary.forEach((p, i) => {
    if (p === "forearms") return;
    count.set(p, (count.get(p) ?? 0) + (i === 0 ? 2 : 1));
  }));
  return [...count.entries()].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([p]) => muscleName(p)).join(", ");
}

export type CoveragePill = { tone: "green" | "amber"; dots: boolean[]; text: string };
/** Under a workout when the query is one muscle with angles. Null when it covers none. */
export function coveragePill(group: AngleGroup, covered: readonly string[]): CoveragePill | null {
  const angles = anglesOf(group);
  const dots = angles.map((x) => covered.includes(x.key));
  const n = dots.filter(Boolean).length;
  if (n === 0) return null;
  if (n === angles.length) return { tone: "green", dots, text: `Hits all ${angles.length} angles` };
  const labels = angles.filter((x) => covered.includes(x.key)).map((x) => x.label);
  return { tone: "amber", dots, text: n === 1 ? `${labels[0]} only` : labels.join(" + ") };
}

export const groupLabel = (g: AngleGroup) => GROUP_LABEL[g];
