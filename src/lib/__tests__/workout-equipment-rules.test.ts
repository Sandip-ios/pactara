import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import raw from "./fixtures/match-library.json";
import { buildDailyWorkout, dailyWorkoutSeed } from "../daily-workout";
import { DAILY_STEPS, dailyNeeds, discoverDailyCards } from "../explore/explore-daily";
import { SPLIT_KEYS, splitWeek, type SplitWorkoutDay } from "../training-split";
import {
  EXERCISE_COUNT, FOCUSES, GYM_ONLY_EXERCISES, allowedEquipment, buildMatches, buildSplitWorkout, candidatesFor, compoundFirst, fitsEquipment, isGluteThrust, levelAllows,
  matchSwapOptions, type FocusKey, type MatchEquipment, type MatchExercise, type MatchGoal, type MatchLevel, type MatchMinutes, type MatchWorkout,
} from "../workout-match";

const library: MatchExercise[] = (raw as Omit<MatchExercise, "custom" | "imageStart" | "imagePeak" | "imageBg">[]).map((e) => ({ ...e, custom: false, imageStart: null, imagePeak: null, imageBg: null }));
const byId = new Map(library.map((e) => [e.id, e]));
const get = (id: string) => byId.get(id)!;
// Written out on purpose: the test must not follow the list in the code.
const SEVEN = ["hyperextension-hold-bench", "back-extension", "captains-chair-knee-raise", "captains-chair-leg-raise", "decline-crunch", "dragon-flag", "band-assisted-pull-ups"];
const HOME_OK = ["bench-dips", "triceps-dip-hold-bench", "box-squat", "step-ups", "step-up-to-balance", "incline-push-ups", "decline-push-up", "bench-leg-pull-in", "bench-decline-plank-hold", "banded-hip-thrust"];
const HOME: MatchEquipment[] = ["dumbbells", "kettlebells", "bands", "bodyweight"];
/** All 15 mixes without a gym. */
const HOME_MIXES = Array.from({ length: 15 }, (_, i) => HOME.filter((_e, k) => ((i + 1) >> k) & 1));
const GYM_MIXES: MatchEquipment[][] = [["gym"], ...HOME_MIXES.map((m): MatchEquipment[] => ["gym", ...m])];
const LEVELS: MatchLevel[] = ["beginner", "intermediate", "advanced"];
const GOALS: MatchGoal[] = ["muscle", "strength", "fat", "active"];
const MINUTES: MatchMinutes[] = [20, 30, 45, 60];
const SEEDS = Array.from({ length: 20 }, (_, i) => dailyWorkoutSeed(`member-${i}`, "2026-12-28"));
const today = "2026-12-28";

/** Every different day that any split gives for 1 to 7 training days (days that repeat, or differ only in calf sets, are built once). */
const DAYS: SplitWorkoutDay[] = [...new Map(
  SPLIT_KEYS.flatMap((key) => [1, 2, 3, 4, 5, 6, 7].flatMap((n) => splitWeek(key, Array.from({ length: n }, (_, i) => i)) ?? []))
    .map((d) => [`${d.part}|${d.abs}|${d.calves}`, d] as const),
).values()];
const build = (d: SplitWorkoutDay, equipment: MatchEquipment[], level: MatchLevel, goal: MatchGoal, minutes: MatchMinutes, seed: number) =>
  buildSplitWorkout({ part: d.part, abs: d.abs, calves: d.calves, calfSets: d.calfSets, equipment, level, goal, minutes, library, today, seed });

/** Every problem with a workout, as text; checking this way keeps the big loops fast. */
function problems(w: MatchWorkout, equipment: MatchEquipment[], level: MatchLevel): string[] {
  const out: string[] = [];
  const allowed = allowedEquipment(equipment);
  for (const m of [...w.moves, ...w.warmup]) {
    const e = get(m.exerciseId);
    if (!equipment.includes("gym") && SEVEN.includes(e.id)) out.push(`needs a gym: ${e.id}`);
    if (!allowed.has(e.equipment)) out.push(`needs ${e.equipment}: ${e.id}`);
    if (!levelAllows(level, e.difficulty)) out.push(`too hard: ${e.id}`);
  }
  if (new Set(w.moves.map((m) => m.exerciseId)).size !== w.moves.length) out.push("same move twice");
  return out;
}
const mainThrust = (w: MatchWorkout) => w.moves.some((m) => !m.extra && isGluteThrust(get(m.exerciseId)));

describe("exercises that need gym gear but are tagged bodyweight or band", () => {
  it("are the seven, and fit only a member with a gym", () => {
    expect([...GYM_ONLY_EXERCISES].sort()).toEqual([...SEVEN].sort());
    for (const id of SEVEN) {
      for (const mix of [[], ...HOME_MIXES]) expect(fitsEquipment(get(id), mix), `${id} ${mix}`).toBe(false);
      for (const mix of GYM_MIXES) expect(fitsEquipment(get(id), mix), id).toBe(true);
    }
    for (const id of HOME_OK) expect(fitsEquipment(get(id), ["bands"]), id).toBe(true);
  });
  it("never appear without a gym, for every level, day of every 1 to 7 day split and mix of equipment, 20 members each", () => {
    const bad = new Set<string>();
    for (const eq of HOME_MIXES) for (const level of LEVELS) for (const d of DAYS) SEEDS.forEach((seed, i) => {
      // Goal and time take turns; the goal never changes which exercises are picked (next test).
      const minutes = MINUTES[i % 4]!;
      const tag = `${eq}|${level}|${d.part}|${minutes}`;
      const w = build(d, eq, level, GOALS[(i >> 2) % 4]!, minutes, seed)?.workout;
      if (!w) { bad.add(`${tag} empty`); return; }
      if (d.part !== "Mobility" && w.moves.length !== EXERCISE_COUNT[minutes]) bad.add(`${tag} has ${w.moves.length}`);
      if (d.part === "Glutes" && !mainThrust(w)) bad.add(`${tag} no thrust`);
      for (const p of problems(w, eq, level)) bad.add(`${tag} ${p}`);
    });
    expect([...bad]).toEqual([]);
  }, 300_000);
  it("the goal changes sets, reps and names, never the exercises", () => {
    for (const d of DAYS) for (const eq of [["bodyweight"], ["bands"], ["gym"]] as MatchEquipment[][]) for (const level of LEVELS) {
      const ids = GOALS.map((goal) => { const w = build(d, eq, level, goal, 30, SEEDS[3]!)!.workout; return [...w.moves, ...w.warmup].map((m) => m.exerciseId).join(); });
      expect(new Set(ids).size, `${d.part} ${eq} ${level}`).toBe(1);
    }
  }, 60_000);
  it("never appear in Workout Match or in a daily workout without a gym, warm-up included", () => {
    for (const eq of HOME_MIXES) for (const level of LEVELS) for (const f of FOCUSES) {
      for (const w of buildMatches({ focus: [f.key], equipment: eq, level, goal: "muscle", minutes: 45, library, history: [], today }).workouts) expect(problems(w, eq, level), `${f.key} ${eq} ${level}`).toEqual([]);
    }
  }, 60_000);
  it("still reach gym members, and swaps follow the same rule", () => {
    const pool = new Set(candidatesFor({ equipment: ["gym"], level: "advanced", library }, FOCUSES.flatMap((f) => f.parts)).map((e) => e.id));
    for (const id of SEVEN) expect(pool.has(id), id).toBe(true);
    const crunch = get("captains-chair-knee-raise");
    const swaps = (equipment: MatchEquipment[] | null) => matchSwapOptions(crunch, library, equipment, [], 999).filter((e) => SEVEN.includes(e.id)).map((e) => e.id);
    expect(swaps(["bodyweight"])).toEqual([]);
    expect(swaps(["gym"])).toContain("decline-crunch");
    // No equipment filter: as before.
    expect(swaps(null)).toContain("decline-crunch");
  });
  it("Discover: own-setup workouts have none, and a borrowed gym workout with one says it needs a gym", () => {
    const setup = { equipment: ["bodyweight"] as MatchEquipment[], level: "intermediate" as const, goal: "muscle" as const, minutes: 30 as const };
    for (const seed of SEEDS) for (const c of discoverDailyCards({ setup, recent: [], localDate: today, seed, override: null, library })) {
      const has = c.daily.workout.moves.some((m) => SEVEN.includes(m.exerciseId));
      if (!DAILY_STEPS[c.step]!.startsWith("Full gym")) expect(has, c.key).toBe(false);
      if (has) expect(c.needs, c.key).toBe("gym");
    }
    const w = { moves: [{ exerciseId: "back-extension" }] } as unknown as MatchWorkout;
    expect(dailyNeeds(w, setup, (id) => get(id).equipment)).toBe("gym");
    expect(dailyNeeds(w, { ...setup, equipment: ["gym"] }, (id) => get(id).equipment)).toBeNull();
  }, 60_000);
});

describe("glute days have a hip thrust or glute bridge", () => {
  it("counts reps, not holds or a press from a bridge", () => {
    for (const id of ["hip-thrust", "glute-bridge", "single-leg-glute-bridge", "banded-kneeling-hip-thrust"]) expect(isGluteThrust(get(id)), id).toBe(true);
    for (const id of ["glute-bridge-hold", "single-leg-hip-thrust-hold", "thoracic-bridge", "one-arm-kettlebell-floor-glute-bridge-press", "thruster"]) expect(isGluteThrust(get(id)), id).toBe(false);
  });
  it("on every Glutes day, with and without a gym, at the same count and with its extras in place", () => {
    const bad = new Set<string>();
    const days = DAYS.filter((d) => d.part === "Glutes");
    expect(days.length).toBeGreaterThan(0);
    for (const eq of [...GYM_MIXES, ...HOME_MIXES]) for (const level of LEVELS) for (const d of days) SEEDS.forEach((seed, i) => {
      const minutes = MINUTES[i % 4]!;
      const tag = `${eq}|${level}|${minutes}|${d.abs}|${d.calves}`;
      const w = build(d, eq, level, GOALS[(i >> 2) % 4]!, minutes, seed)?.workout;
      if (!w) { bad.add(`${tag} empty`); return; }
      if (!mainThrust(w)) bad.add(`${tag} no thrust`);
      if (w.moves.length !== EXERCISE_COUNT[minutes]) bad.add(`${tag} has ${w.moves.length}`);
      if (w.moves.filter((m) => m.extra).map((m) => m.extra).join() !== [...(d.calves ? ["calves"] : []), ...(d.abs ? ["abs", "abs"] : [])].join()) bad.add(`${tag} extras`);
      if (compoundFirst(w.moves).some((m, k) => m !== w.moves[k])) bad.add(`${tag} order`);
      if (w.totalSets !== w.moves.reduce((n, m) => n + m.dose.sets, 0)) bad.add(`${tag} sets`);
      const groups = w.moves.map((m) => get(m.exerciseId).variationGroup).filter(Boolean);
      if (new Set(groups).size !== groups.length) bad.add(`${tag} same variation group`);
      for (const p of problems(w, eq, level)) bad.add(`${tag} ${p}`);
    });
    expect([...bad]).toEqual([]);
  }, 300_000);
  it("in every Workout Match and daily workout that includes Glutes", () => {
    for (const focus of [["glutes"], ["glutes", "core"], ["legs", "glutes"], ["push", "pull", "glutes"]] as FocusKey[][]) for (const eq of [["gym"], ...HOME_MIXES] as MatchEquipment[][]) for (const level of LEVELS) for (const minutes of MINUTES) {
      const { workouts } = buildMatches({ focus, equipment: eq, level, goal: "muscle", minutes, library, history: [], today });
      expect(workouts.length).toBeGreaterThan(0);
      for (const w of workouts) {
        expect(mainThrust(w), `${focus} ${eq} ${level} ${minutes} ${w.moves.map((m) => m.name)}`).toBe(true);
        expect(problems(w, eq, level)).toEqual([]);
        expect(w.moves).toHaveLength(EXERCISE_COUNT[minutes]);
      }
    }
    expect(mainThrust(buildDailyWorkout({ setup: null, focus: ["glutes", "core"], library, localDate: today, seed: 7 })!.workout)).toBe(true);
  }, 120_000);
  it("mostly uses the heaviest kind they own, with some variety, and is the same every time", () => {
    const d = DAYS.find((x) => x.part === "Glutes")!;
    const picks = (eq: MatchEquipment[]) => Array.from({ length: 60 }, (_, i) => build(d, eq, "intermediate", "muscle", 45, i * 7919)!.workout.moves.map((m) => get(m.exerciseId)).find(isGluteThrust)!);
    for (const [eq, gear] of [[["gym"], ["barbell", "machine"]], [["dumbbells"], ["dumbbell"]], [["kettlebells"], ["kettlebell"]], [["bands"], ["band"]]] as [MatchEquipment[], string[]][]) {
      const got = picks(eq);
      expect(got.filter((e) => gear.includes(e.equipment)).length, `${eq}`).toBeGreaterThan(30);
      expect(new Set(got.map((e) => e.id)).size, `${eq}`).toBeGreaterThan(1);
      expect(picks(eq)).toEqual(got);
    }
  }, 60_000);
});

describe("gym members without glutes in the workout", () => {
  // Warm-up fallback changes only the warm-up; the main moves and workout metadata stay as before.
  it("get the same main moves and workout metadata they got before", () => {
    const h = createHash("sha256");
    for (const level of LEVELS) for (const minutes of MINUTES) {
      for (const f of FOCUSES) if (f.key !== "glutes") for (const w of buildMatches({ focus: [f.key], equipment: ["gym"], level, goal: "strength", minutes, library, history: [], today }).workouts) h.update(JSON.stringify({ ...w, warmup: [] }));
      for (const d of DAYS) if (d.part !== "Glutes") {
        const built = build(d, ["gym"], level, "muscle", minutes, SEEDS[1]!);
        h.update(JSON.stringify(built ? { ...built, workout: { ...built.workout, warmup: [] } } : built));
      }
    }
    expect(h.digest("hex").slice(0, 16)).toBe("e5a4932c41dd464d");
  }, 60_000);
});
