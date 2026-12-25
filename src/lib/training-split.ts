/**
 * Training splits for the plan setup (new-version signup): which splits fit a
 * number of days, what each day trains, where abs and calves go, and the copy
 * that goes with them. Pure: no React, no I/O.
 * Weekdays are 0 = Monday … 6 = Sunday, like user_plans.training_days.
 */

export type SplitKey = "full" | "ul" | "ulf" | "ppl" | "mix" | "pair" | "one" | "gl";
export type SplitPart =
  | "Full Body" | "Upper" | "Lower" | "Legs" | "Push" | "Pull" | "Glutes" | "Quads" | "Hamstrings"
  | "Chest & Back" | "Shoulders & Arms" | "Chest & Triceps" | "Back & Biceps"
  | "Chest" | "Back" | "Shoulders" | "Arms" | "Mobility";
/** c chest, b back, s shoulders, t triceps, p biceps, q quads, h glutes/hamstrings. */
export type SplitMuscle = "c" | "b" | "s" | "t" | "p" | "q" | "h";
export type SplitGoal = "muscle" | "fat_loss" | "glutes" | "strength";
export type SplitExperience = "new" | "some" | "regular";

export const SPLIT_KEYS: SplitKey[] = ["full", "ul", "ulf", "ppl", "mix", "pair", "one", "gl"];
export const SPLIT_MUSCLES: SplitMuscle[] = ["c", "b", "s", "t", "p", "q", "h"];
export const isSplitKey = (v: unknown): v is SplitKey => typeof v === "string" && (SPLIT_KEYS as string[]).includes(v);

type SplitDef = { key: SplitKey; label: string; patterns: Partial<Record<number, SplitPart[]>> };
const FULL: SplitPart[] = ["Full Body"];
const UL: SplitPart[] = ["Upper", "Lower"];
const PPL: SplitPart[] = ["Push", "Pull", "Legs"];
/** Key, label and the repeating pattern for each number of days it is offered for. */
export const SPLITS: SplitDef[] = [
  { key: "full", label: "Full Body", patterns: { 1: FULL, 2: FULL, 3: FULL, 4: FULL } },
  { key: "ul", label: "Upper Lower", patterns: { 2: UL, 4: UL, 5: UL, 6: UL } },
  { key: "ulf", label: "Upper Lower Full", patterns: { 3: ["Upper", "Lower", "Full Body"] } },
  { key: "ppl", label: "Push Pull Legs", patterns: { 3: PPL, 6: PPL } },
  { key: "mix", label: "Push Pull Legs + Upper Lower", patterns: { 5: ["Push", "Pull", "Legs", "Upper", "Lower"] } },
  {
    key: "pair",
    label: "Muscle Pairs",
    patterns: {
      3: ["Chest & Back", "Legs", "Shoulders & Arms"],
      4: ["Chest & Back", "Quads", "Shoulders & Arms", "Hamstrings"],
      5: ["Chest & Back", "Quads", "Shoulders & Arms", "Chest & Back", "Hamstrings"],
      6: ["Chest & Back", "Shoulders & Arms", "Legs"],
    },
  },
  {
    key: "one",
    label: "Body Part Split",
    patterns: {
      4: ["Chest & Triceps", "Back & Biceps", "Legs", "Shoulders"],
      5: ["Chest", "Back", "Legs", "Shoulders", "Arms"],
      6: ["Chest", "Back", "Quads", "Shoulders", "Arms", "Hamstrings"],
    },
  },
  {
    key: "gl",
    label: "Glute Focus",
    patterns: {
      2: ["Glutes", "Full Body"],
      3: ["Glutes", "Upper", "Full Body"],
      4: ["Glutes", "Upper", "Lower", "Full Body"],
      5: ["Glutes", "Upper", "Lower", "Upper", "Lower"],
      6: ["Glutes", "Upper", "Lower"],
    },
  },
];
const SPLIT = new Map(SPLITS.map((s) => [s.key, s]));
export const splitLabel = (key: SplitKey) => SPLIT.get(key)?.label ?? key;

export const PART_MUSCLES: Record<SplitPart, string> = {
  "Full Body": "cbstpqh", Upper: "cbstp", Lower: "qh", Legs: "qh", Push: "cst", Pull: "bp", Glutes: "h", Quads: "q", Hamstrings: "h",
  "Chest & Back": "cb", "Shoulders & Arms": "stp", "Chest & Triceps": "ct", "Back & Biceps": "bp",
  Chest: "c", Back: "b", Shoulders: "s", Arms: "tp", Mobility: "",
};
export const isSplitPart = (v: unknown): v is SplitPart => typeof v === "string" && v in PART_MUSCLES;
/** A workout that trains quads or glutes/hamstrings. */
export const trainsLegs = (part: SplitPart) => /[qh]/.test(PART_MUSCLES[part]);

const clampDays = (n: number) => Math.max(0, Math.min(7, Math.floor(n)));

/**
 * The week's parts in training order for `n` days, or null when the split is
 * not offered for that many days. The list for min(n, 6) repeats to fill
 * min(n, 6) days; a 7th day is always Mobility.
 */
export function splitPattern(key: SplitKey, n: number): SplitPart[] | null {
  const days = clampDays(n);
  if (days < 1) return null;
  const base = Math.min(days, 6);
  const list = SPLIT.get(key)?.patterns[base];
  if (!list?.length) return null;
  const out: SplitPart[] = Array.from({ length: base }, (_, i) => list[i % list.length]!);
  if (days === 7) out.push("Mobility");
  return out;
}

export type MuscleCounts = Record<SplitMuscle, number>;
/** How many of the week's workouts hit each muscle, and the smallest of them. */
export function splitCounts(key: SplitKey, n: number): { counts: MuscleCounts; low: number } | null {
  const pattern = splitPattern(key, n);
  if (!pattern) return null;
  const counts: MuscleCounts = { c: 0, b: 0, s: 0, t: 0, p: 0, q: 0, h: 0 };
  for (const part of pattern) for (const m of PART_MUSCLES[part]) counts[m as SplitMuscle] += 1;
  return { counts, low: Math.min(...SPLIT_MUSCLES.map((m) => counts[m])) };
}

/** "Every muscle twice a week", "Glutes twice, the rest once" … under a split's name. */
export function frequencyLabel(key: SplitKey, n: number): string | null {
  const c = splitCounts(key, n);
  if (!c) return null;
  const { counts, low } = c;
  if (low > 2) return `Every muscle ${low} times a week`;
  if (low > 1) return "Every muscle twice a week";
  if (counts.h > 1 && counts.c > 1) return "Glutes and upper body twice, quads once";
  if (counts.h > 1 && counts.c < 2 && counts.q < 2) return "Glutes twice, the rest once";
  if (counts.c > 1 && counts.b > 1) return "Chest and back twice, the rest once";
  return clampDays(n) === 1 ? "Every muscle once a week" : "Most muscles once a week";
}

/** The split we suggest first. */
export function recommendedSplit(n: number, goal: SplitGoal | null | undefined, experience: SplitExperience | null | undefined): SplitKey {
  const days = clampDays(n);
  if (days <= 1) return "full";
  if (goal === "glutes") return "gl";
  if (days <= 3) return "full";
  if (experience === "new") return days === 4 ? "full" : "ul";
  if (days === 4) return "ul";
  if (days === 5) return "mix";
  return "ppl";
}

export type SplitOffer = { key: SplitKey; label: string; pattern: SplitPart[]; frequency: string; recommended: boolean };
/** Splits offered for `n` days: recommended first, then every-muscle-twice splits, then the rest. */
export function offeredSplits(n: number, goal: SplitGoal | null | undefined, experience: SplitExperience | null | undefined): SplitOffer[] {
  const rec = recommendedSplit(n, goal, experience);
  const all = SPLITS.flatMap((s) => {
    const pattern = splitPattern(s.key, n);
    const c = splitCounts(s.key, n);
    return pattern && c ? [{ key: s.key, label: s.label, pattern, frequency: frequencyLabel(s.key, n) ?? "", recommended: s.key === rec, low: c.low }] : [];
  });
  const rank = (o: (typeof all)[number]) => (o.recommended ? 0 : o.low > 1 ? 1 : 2);
  return all
    .map((o, i) => ({ o, i }))
    .sort((x, y) => rank(x.o) - rank(y.o) || x.i - y.i)
    .map(({ o }) => ({ key: o.key, label: o.label, pattern: o.pattern, frequency: o.frequency, recommended: o.recommended }));
}
export const isSplitOffered = (key: SplitKey, n: number) => splitPattern(key, n) !== null;

/** Monday = 0 … Sunday = 6 for a yyyy-mm-dd. */
export function splitWeekday(localDate: string): number {
  return (new Date(`${localDate}T12:00:00Z`).getUTCDay() + 6) % 7;
}

/** The member's days, distinct, starting from the start weekday (today first). */
export function trainingOrder(days: readonly number[], startWeekday: number): number[] {
  const uniq = [...new Set(days.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  const from = (d: number) => (d - startWeekday + 7) % 7;
  return uniq.sort((a, b) => from(a) - from(b));
}

const circular = (a: number, b: number) => Math.min(Math.abs(a - b), 7 - Math.abs(a - b));

/** About 12 calf sets a week: 4 a workout with 3 or fewer calf days, 3 with 4 or 5. */
export const calfSetsFor = (calfDays: number) => (calfDays <= 3 ? 4 : 3);

export type SplitWorkoutDay = { weekday: number; part: SplitPart; abs: boolean; calves: boolean; calfSets: number };
/**
 * The week's workouts in training order (`days` must already be in training
 * order). Abs go on the two workouts furthest apart in the week; calves on up
 * to five, leg workouts first. Mobility days get neither.
 */
export function splitWeek(key: SplitKey, days: readonly number[]): SplitWorkoutDay[] | null {
  const pattern = splitPattern(key, days.length);
  if (!pattern || new Set(days).size !== days.length) return null;
  const list = days.map((weekday, i) => ({ weekday, part: pattern[i % pattern.length]!, abs: false, calves: false, calfSets: 0 }));
  const work = list.filter((d) => d.part !== "Mobility");

  if (work.length === 1) work[0]!.abs = true;
  else if (work.length > 1) {
    let best: [number, number] = [0, 1];
    let far = -1;
    for (let i = 0; i < work.length; i++) {
      for (let j = i + 1; j < work.length; j++) {
        const d = circular(work[i]!.weekday, work[j]!.weekday);
        if (d > far) { far = d; best = [i, j]; }
      }
    }
    work[best[0]]!.abs = true;
    work[best[1]]!.abs = true;
  }

  const calfDays = [...work.filter((d) => trainsLegs(d.part)), ...work.filter((d) => !trainsLegs(d.part))].slice(0, 5);
  const sets = calfSetsFor(calfDays.length);
  for (const d of calfDays) { d.calves = true; d.calfSets = sets; }
  return list;
}

/** The line under the day picker. */
export function aimLine(n: number): string {
  const days = clampDays(n);
  if (days <= 1) return "A good start, with abs and calves included.";
  if (days === 2) return "Aim to train every muscle twice a week. Abs and calves are in both workouts.";
  return `Aim to train every muscle twice a week. Calves get ${Math.min(days, 5)} days, abs get 2.`;
}

/** What is stored in training_splits: `days` in training order. */
export type SavedSplit = { split: SplitKey; days: number[]; startsOn: string };
export type SplitToday = { rest: false; part: SplitPart; abs: boolean; calves: boolean; calfSets: number } | { rest: true };

/** Mon..Sun for the weekly plan: each weekday's workout, or rest. Null for a split that doesn't fit its days. */
export function splitWeekView(saved: Pick<SavedSplit, "split" | "days">): SplitToday[] | null {
  const week = splitWeek(saved.split, saved.days);
  if (!week) return null;
  return Array.from({ length: 7 }, (_, weekday): SplitToday => {
    const d = week.find((w) => w.weekday === weekday);
    return d ? { rest: false, part: d.part, abs: d.abs, calves: d.calves, calfSets: d.calfSets } : { rest: true };
  });
}

/**
 * What a saved split means on one local date: the part with its extras, or
 * rest. Null before the start date or when the saved row doesn't fit, so the
 * caller falls back to the behavior without a split.
 */
export function partForDate(saved: SavedSplit | null | undefined, localDate: string): SplitToday | null {
  if (!saved || localDate < saved.startsOn) return null;
  return splitWeekView(saved)?.[splitWeekday(localDate)] ?? null;
}
