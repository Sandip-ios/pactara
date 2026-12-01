/**
 * Discover search (new version): what the search text means (muscles, one
 * part, equipment, leftover words), exercise matching and ranking, the
 * part/muscle tab layout and workout muscle matching. Pure, no React.
 */
import { normalizeSearch } from "./discover-page";
import { MUSCLE_INFO, PARTS, muscleName, musclesOfExercise, partOf, partsOf, type Muscle, type Part } from "./muscle-parts";

export type ExEquipment = "dumbbell" | "barbell" | "cable" | "machine" | "bodyweight" | "band" | "kettlebell" | "other";

export type Understood = {
  /** Muscles the text names ("arms" → biceps, triceps, forearms). */
  groups: Muscle[];
  /** One specific part ("side delts", "brachioradialis"). */
  part: Part | null;
  /** The broad word when one names several muscles ("legs"). */
  broad: string | null;
  /** Equipment filter; null = any. */
  equipment: ExEquipment[] | null;
  /** Words left after taking out muscle and equipment words. */
  words: string[];
};

type Hit = { groups?: Muscle[]; part?: string; broad?: string; equipment?: ExEquipment[] };
const LEGS: Muscle[] = ["quads", "hamstrings", "glutes", "calves", "adductors"];
const ARMS: Muscle[] = ["biceps", "triceps", "forearms"];
const UPPER: Muscle[] = ["chest", "back", "shoulders", "biceps", "triceps"];

/** Broad words: how the intro line talks about them. */
export const BROAD: Record<string, { label: string; possessive: string; complete: string }> = {
  legs: { label: "Legs", possessive: "legs have", complete: "complete legs" },
  arms: { label: "Arms", possessive: "arms have", complete: "complete arms" },
  "upper body": { label: "Upper body", possessive: "upper body has", complete: "a complete upper body" },
  "lower body": { label: "Lower body", possessive: "lower body has", complete: "a complete lower body" },
  push: { label: "Push", possessive: "push day has", complete: "a complete push day" },
  pull: { label: "Pull", possessive: "pull day has", complete: "a complete pull day" },
};

/** Longest phrases are matched first, so "upper chest" wins over "chest". */
const PHRASES: Record<string, Hit> = {
  "six pack": { groups: ["core"] },
  "upper chest": { part: "chest_upper" },
  "lower chest": { part: "chest_lower" },
  "middle chest": { part: "chest_middle" },
  "mid chest": { part: "chest_middle" },
  "side delts": { part: "delts_side" },
  "side delt": { part: "delts_side" },
  "lateral delts": { part: "delts_side" },
  "lateral delt": { part: "delts_side" },
  "rear delts": { part: "delts_rear" },
  "rear delt": { part: "delts_rear" },
  "front delts": { part: "delts_front" },
  "front delt": { part: "delts_front" },
  "upper back": { part: "back_upper" },
  "lower back": { part: "back_lower" },
  "upper traps": { part: "traps_upper" },
  "middle traps": { part: "back_upper" },
  "mid traps": { part: "back_upper" },
  "lower traps": { part: "traps_lower" },
  "long head": { part: "biceps_long" },
  "short head": { part: "biceps_short" },
  "rectus femoris": { part: "quads_rectus" },
  "vastus lateralis": { part: "quads_lateralis" },
  "vastus medialis": { part: "quads_medialis" },
  "vastus intermedius": { groups: ["quads"] },
  "outer quads": { part: "quads_lateralis" },
  "inner thigh": { part: "adductors" },
  "inner thighs": { part: "adductors" },
  "gluteus maximus": { part: "glutes_max" },
  "glute max": { part: "glutes_max" },
  "gluteus medius": { part: "glutes_medius" },
  "glute medius": { part: "glutes_medius" },
  "gluteus minimus": { part: "glutes_medius" },
  "side glutes": { part: "glutes_medius" },
  "rectus abdominis": { part: "core_rectus" },
  "transverse abdominis": { part: "core_transverse" },
  "hip hinge": { part: "hamstrings_hinge" },
  "upper body": { groups: UPPER, broad: "upper body" },
  "lower body": { groups: LEGS, broad: "lower body" },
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
  lats: { part: "back_lats" },
  lat: { part: "back_lats" },
  rhomboids: { part: "back_upper" },
  back: { groups: ["back"] },
  traps: { groups: ["back"] },
  trap: { groups: ["back"] },
  biceps: { groups: ["biceps"] },
  bicep: { groups: ["biceps"] },
  brachialis: { part: "biceps_brachialis" },
  brachioradialis: { part: "biceps_brachioradialis" },
  triceps: { groups: ["triceps"] },
  tricep: { groups: ["triceps"] },
  forearms: { groups: ["forearms"] },
  forearm: { groups: ["forearms"] },
  grip: { part: "forearms_grip" },
  flexors: { part: "forearms_flexors" },
  extensors: { part: "forearms_extensors" },
  arms: { groups: ARMS, broad: "arms" },
  arm: { groups: ARMS, broad: "arms" },
  legs: { groups: LEGS, broad: "legs" },
  leg: { groups: LEGS, broad: "legs" },
  quads: { groups: ["quads"] },
  quad: { groups: ["quads"] },
  quadriceps: { groups: ["quads"] },
  vastus: { groups: ["quads"] },
  hamstrings: { groups: ["hamstrings"] },
  hamstring: { groups: ["hamstrings"] },
  hammies: { groups: ["hamstrings"] },
  calves: { groups: ["calves"] },
  calf: { groups: ["calves"] },
  gastrocnemius: { part: "calves_gastroc" },
  gastroc: { part: "calves_gastroc" },
  soleus: { part: "calves_soleus" },
  adductors: { groups: ["adductors"] },
  adductor: { groups: ["adductors"] },
  obliques: { part: "core_obliques" },
  oblique: { part: "core_obliques" },
  transverse: { part: "core_transverse" },
  push: { groups: ["chest", "shoulders", "triceps"], broad: "push" },
  pull: { groups: ["back", "biceps"], broad: "pull" },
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
  for (const ph of Object.keys(PHRASES).sort((x, y) => y.length - x.length)) {
    if (rest.includes(` ${ph} `)) {
      hits.push(PHRASES[ph]!);
      rest = rest.replace(` ${ph} `, " ");
    }
  }
  const words: string[] = [];
  for (const w of rest.trim().split(" ").filter(Boolean)) {
    const h = WORDS[w];
    if (h) hits.push(h);
    else words.push(w);
  }
  const groups: Muscle[] = [];
  let part: Part | null = null;
  let broad: string | null = null;
  let equipment: ExEquipment[] | null = null;
  for (const h of hits) {
    if (h.part && !part) part = partOf(h.part);
    if (h.broad && !broad) broad = h.broad;
    for (const g of h.groups ?? []) if (!groups.includes(g)) groups.push(g);
    if (h.equipment) equipment = [...new Set([...(equipment ?? []), ...h.equipment])];
  }
  if (part && !groups.includes(part.muscle)) groups.unshift(part.muscle);
  if (groups.length < 2) broad = null;
  return { groups, part, broad, equipment, words };
}

export type SearchExercise = {
  id: string;
  name: string;
  primary: string[];
  equipment: string;
  imageStart: string | null;
  imagePeak?: string | null;
  difficulty: string | null;
  /** Every part it trains (muscle-parts.ts); empty when untagged. */
  parts: string[];
  category?: string;
};

const EQUIP_RANK: Record<string, number> = { bodyweight: 0, dumbbell: 0, band: 1, kettlebell: 1, cable: 2, barbell: 2, machine: 3 };
const DIFF_RANK: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2 };
/** Lower is a better pick: bodyweight/dumbbell staples, beginner, has a photo, moving (not a hold), fewer parts, short common name. */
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
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
export const equipmentName = (e: string) => EQUIPMENT_NAME[e] ?? cap(e);

/** Details sheet TRAINS tags: "Biceps · Long head" for every part, else its main muscle. */
export function trainsTags(e: Pick<SearchExercise, "parts" | "primary">): string[] {
  const tags = e.parts.map(partOf).filter((x): x is Part => !!x).map((x) => (x.label === MUSCLE_INFO[x.muscle].label ? x.label : `${MUSCLE_INFO[x.muscle].label} · ${x.label}`));
  if (tags.length) return tags;
  return e.primary[0] ? [muscleName(e.primary[0])] : [];
}

const nameHas = (name: string, words: readonly string[]) => {
  const n = normalizeSearch(name);
  return words.length > 0 && words.every((w) => n.includes(w));
};

/** Search muscle membership is parts-only, never the legacy primary fallback. */
const searchMuscles = (e: SearchExercise) => e.parts.map(partOf).flatMap((p) => p ? [p.muscle] : []);
const eligibleForParts = (e: SearchExercise) => !["cardio", "stretching"].includes(e.category ?? "");
const singlePartFirst = <T extends SearchExercise>(rows: T[]): T[] =>
  [...rows.filter((e) => e.parts.length === 1), ...rows.filter((e) => e.parts.length !== 1)];

/** Exercises for the search: name matches first, then by muscle/part, staples first. */
export function searchExercises<T extends SearchExercise>(lib: readonly T[], text: string, u: Understood = understandQuery(text)): T[] {
  const eqOk = (e: T) => !u.equipment || u.equipment.includes(e.equipment as ExEquipment);
  const allWords = normalizeSearch(text).split(/\s+/).filter(Boolean);
  // Equipment words narrow the list rather than having to appear in the name.
  const nameWords = allWords.filter((w) => !WORDS[w]?.equipment);
  const muscleHit = (e: T) => {
    if (u.part) return e.parts.includes(u.part.key);
    if (!u.groups.length) return false;
    const ms = searchMuscles(e);
    return u.groups.some((g) => ms.includes(g));
  };
  const byName: T[] = [];
  const byMuscle: T[] = [];
  for (const e of lib) {
    if (!eqOk(e)) continue;
    if (u.groups.length && (!eligibleForParts(e) || !muscleHit(e))) continue;
    if (nameWords.length && nameHas(e.name, nameWords)) byName.push(e);
    else if (muscleHit(e) && (!u.words.length || nameHas(e.name, u.words))) byMuscle.push(e);
    else if (!nameWords.length && u.equipment && !u.groups.length && !u.words.length) byMuscle.push(e);
  }
  const partIdx = (e: T) => {
    const i = Math.min(...e.parts.map((k) => PARTS.findIndex((x) => x.key === k)).filter((i) => i >= 0));
    return Number.isFinite(i) ? i : 999;
  };
  byName.sort(byStaple);
  byMuscle.sort((x, y) => (u.part ? 0 : partIdx(x) - partIdx(y)) || byStaple(x, y));
  return [...byName, ...byMuscle];
}

/** One tab under the search box: a part of one muscle, or one muscle of a broad query. */
export type SearchTab<T> = {
  key: string;
  label: string;
  /** Few words next to the All-tab heading. */
  tag: string;
  /** "<label>: <about>" line on its own tab. */
  about: string;
  note: string | null;
  exercises: T[];
};
export type SearchLayout<T> =
  | { kind: "plain" }
  | { kind: "tabs"; by: "part" | "muscle"; title: string; intro: { bold: string; rest: string }; noun: "parts" | "muscles"; possessive: string; tabs: SearchTab<T>[]; initial: string };

/** One muscle → tabs per part; a broad query (legs, arms) → tabs per muscle; anything with name words → plain sections. */
export function searchLayout<T extends SearchExercise>(results: readonly T[], u: Understood): SearchLayout<T> {
  if (u.words.length || !u.groups.length) return { kind: "plain" };
  const sorted = results.filter(eligibleForParts).sort(byStaple);
  if (u.groups.length === 1 || u.part) {
    const m = u.part?.muscle ?? u.groups[0]!;
    const info = MUSCLE_INFO[m];
    const tabs = partsOf(m)
      .map((x) => ({ key: x.key, label: x.label, tag: x.tag, about: x.about, note: x.note ?? null, exercises: singlePartFirst(sorted.filter((e) => e.parts.includes(x.key))) }))
      .filter((t) => t.exercises.length > 0);
    if (!tabs.length) return { kind: "plain" };
    const intro = tabs.length === 1
      ? { bold: `${tabs[0]!.label}:`, rest: ` ${tabs[0]!.about}` }
      : { bold: `Your ${info.possessive} ${tabs.length} parts.`, rest: ` Pick one exercise from each for ${info.complete}.` };
    const initial = u.part && tabs.some((t) => t.key === u.part!.key) ? u.part.key : "all";
    return { kind: "tabs", by: "part", title: info.label, intro, noun: "parts", possessive: `your ${info.label.toLowerCase()}`, tabs, initial };
  }
  const b = u.broad ? BROAD[u.broad] : null;
  const tabs = u.groups
    .map((m) => ({ key: m, label: MUSCLE_INFO[m].label, tag: partsOf(m).map((x) => x.label.toLowerCase()).slice(0, 2).join(" · "), about: "", note: null, exercises: singlePartFirst(sorted.filter((e) => searchMuscles(e).includes(m))) }))
    .filter((t) => t.exercises.length > 0)
    .map((t) => ({ ...t, about: `${t.exercises.length} ${t.exercises.length === 1 ? "exercise" : "exercises"} for your ${t.label.toLowerCase()}.` }));
  if (!tabs.length) return { kind: "plain" };
  const title = b?.label ?? tabs.map((t) => t.label).join(" and ");
  const intro = b
    ? { bold: `Your ${b.possessive} ${tabs.length} muscles.`, rest: ` Pick one exercise from each for ${b.complete}.` }
    : { bold: `${tabs.length} muscles.`, rest: " Pick one exercise from each." };
  return { kind: "tabs", by: "muscle", title, intro, noun: "muscles", possessive: b ? `your ${b.label.toLowerCase()}` : "these muscles", tabs, initial: "all" };
}

/** Other tabs an exercise also appears under ("+ Brachioradialis"). */
export function alsoIn<T extends SearchExercise>(tabs: readonly SearchTab<T>[], e: T, current: string): string[] {
  return tabs.filter((t) => t.key !== current && t.exercises.some((x) => x.id === e.id)).map((t) => t.label);
}

export type WorkoutExerciseTag = { parts: string[]; primary: string[] };

/** How much of a workout works the searched muscles or part (0-1). */
export function workoutMuscleMatch(tags: readonly WorkoutExerciseTag[], groups: readonly Muscle[], part: Part | null) {
  if (!tags.length) return { share: 0, covered: 0 };
  const hits = tags.filter((t) => (part ? t.parts.includes(part.key) : musclesOfExercise(t).some((g) => groups.includes(g))));
  const covered = groups.length === 1 ? partsOf(groups[0]!).filter((x) => tags.some((t) => t.parts.includes(x.key))).length : 0;
  return { share: hits.length / tags.length, covered };
}

/** A workout's main muscles, max 2, most exercises first ("Biceps, Triceps"). */
export function workoutMuscleLine(tags: readonly WorkoutExerciseTag[]): string {
  const count = new Map<string, number>();
  tags.forEach((t) => musclesOfExercise(t).forEach((m, i) => count.set(m, (count.get(m) ?? 0) + (i === 0 ? 2 : 1))));
  return [...count.entries()].sort((x, y) => y[1] - x[1]).slice(0, 2).map(([m]) => MUSCLE_INFO[m as Muscle].label).join(", ");
}
