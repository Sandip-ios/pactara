import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import raw from "./fixtures/match-library.json";
import { splitWeek, type SplitKey, type SplitPart } from "../training-split";
import {
  FOCUSES,
  SPLIT_PART_FOCUS,
  buildMatches,
  buildSplitWorkout,
  fitsEquipment,
  isMatchWarmup,
  levelAllows,
  type FocusKey,
  type MatchEquipment,
  type MatchExercise,
  type MatchGoal,
  type MatchLevel,
  type MatchWorkout,
} from "../workout-match";

const library: MatchExercise[] = (raw as Omit<MatchExercise, "custom" | "imageStart" | "imagePeak" | "imageBg">[]).map((e) => ({ ...e, custom: false, imageStart: null, imagePeak: null, imageBg: null }));
const byId = new Map(library.map((e) => [e.id, e]));
const EQUIPMENT: MatchEquipment[] = ["gym", "dumbbells", "kettlebells", "bands", "bodyweight"];
const EQUIPMENT_MIXES: MatchEquipment[][] = Array.from({ length: 32 }, (_, i) => EQUIPMENT.filter((_e, k) => ((i >> k) & 1) === 1));
const LEVELS: MatchLevel[] = ["beginner", "intermediate", "advanced"];
const GOALS: MatchGoal[] = ["muscle", "strength", "fat", "active"];
const today = "2026-12-28";

const SPLIT_CASES = [1, 2, 3, 4, 5, 6, 7].map((days) => {
  const key: SplitKey = days === 1 ? "full" : days === 2 || days === 4 ? "ul" : days === 5 ? "mix" : "ppl";
  const week = splitWeek(key, Array.from({ length: days }, (_, i) => i));
  const day = week?.[0];
  if (!day) throw new Error(`Missing split day for ${key} ${days}`);
  return { days, key, day };
});

function checkWarmup(w: MatchWorkout, equipment: MatchEquipment[], level: MatchLevel) {
  expect(w.warmup.length, `${w.name} has no warm-up`).toBeGreaterThan(0);
  const ids = w.warmup.map((m) => m.exerciseId);
  expect(new Set(ids).size, `${w.name} repeats a warm-up`).toBe(ids.length);
  const main = new Set(w.moves.map((m) => m.exerciseId));
  for (const m of w.warmup) {
    const e = byId.get(m.exerciseId);
    expect(e, m.exerciseId).toBeDefined();
    if (!e) continue;
    expect(fitsEquipment(e, equipment), `${w.name}: ${e.id} needs unavailable gear`).toBe(true);
    expect(levelAllows(level, e.difficulty), `${w.name}: ${e.id} is above level`).toBe(true);
    expect(main.has(e.id), `${w.name}: warm-up is also a main move`).toBe(false);
    expect(m.dose.sets).toBe(1);
    if (e.logType === "timed") {
      expect(m.dose.seconds, `${e.id} needs seconds`).toBeGreaterThan(0);
      expect(m.dose.reps).toBe("");
    } else {
      expect(m.dose.seconds).toBeUndefined();
      expect(m.dose.reps, `${e.id} needs reps`).not.toBe("");
    }
  }
}

describe("no-equipment warm-up fallback", () => {
  it("fills every empty warm-up across goals, levels, equipment and one-to-seven-day splits without changing main moves", () => {
    const mainHash = createHash("sha256");
    for (const focus of FOCUSES) for (const equipment of EQUIPMENT_MIXES) for (const level of LEVELS) for (const goal of GOALS) {
      const result = buildMatches({ focus: [focus.key], equipment, level, goal, minutes: 20, library, history: [], today, max: 1 });
      for (const w of result.workouts) {
        checkWarmup(w, equipment, level);
        mainHash.update(JSON.stringify({ ...w, warmup: [] }));
      }
    }
    for (const { day } of SPLIT_CASES) for (const equipment of EQUIPMENT_MIXES) for (const level of LEVELS) for (const goal of GOALS) {
      const built = buildSplitWorkout({ part: day.part, abs: day.abs, calves: day.calves, calfSets: day.calfSets, equipment, level, goal, minutes: 20, library, today, seed: 12345 });
      expect(built, `${day.part} ${equipment} ${level} ${goal}`).not.toBeNull();
      if (!built) continue;
      checkWarmup(built.workout, equipment, level);
      mainHash.update(JSON.stringify({ ...built, workout: { ...built.workout, warmup: [] } }));
    }
    // Recorded from commit b1073906 with warm-ups removed from the comparison.
    expect(mainHash.digest("hex").slice(0, 16)).toBe("959e09a175c41558");
  }, 30_000);

  it("uses the approved upper, lower and mixed lists, with empty parts and light doses", () => {
    // Remove only the ordinary warm-ups; the approved empty-part exercises stay in the real library.
    const withoutOrdinaryWarmups = library.filter((e) => !(e.parts.length > 0 && isMatchWarmup(e)));
    const cases: { focus: FocusKey[]; expected: string[] }[] = [
      { focus: ["push"], expected: ["inchworm", "cat-cow"] },
      { focus: ["legs"], expected: ["leg-swing-front-to-back", "lateral-leg-swing"] },
      { focus: ["full"], expected: ["worlds-greatest-stretch", "inchworm", "jumping-jacks"] },
      { focus: ["core"], expected: ["worlds-greatest-stretch", "inchworm", "jumping-jacks"] },
      { focus: ["full", "push"], expected: ["worlds-greatest-stretch", "inchworm", "jumping-jacks"] },
      { focus: ["glutes", "core"], expected: ["worlds-greatest-stretch", "inchworm", "jumping-jacks"] },
    ];
    for (const { focus, expected } of cases) {
      const w = buildMatches({ focus, equipment: ["bodyweight"], level: "beginner", goal: "muscle", minutes: 20, library: withoutOrdinaryWarmups, history: [], today, max: 1 }).workouts[0];
      expect(w, focus.join()).toBeDefined();
      if (!w) continue;
      expect(w.warmup).toHaveLength(2);
      expect(w.warmup.every((m) => expected.includes(m.exerciseId)), `${focus}: wrong warm-up list`).toBe(true);
      expect(new Set(w.warmup.map((m) => m.exerciseId)).size).toBe(2);
      for (const m of w.warmup) {
        const e = byId.get(m.exerciseId)!;
        expect(m.parts).toEqual([]);
        if (e.logType === "timed") expect(m.dose).toMatchObject({ sets: 1, reps: "", seconds: 30, restSeconds: 15 });
        else expect(m.dose).toMatchObject({ sets: 1, reps: "10", restSeconds: 15 });
      }
    }
    for (const part of Object.keys(SPLIT_PART_FOCUS) as SplitPart[]) {
      const built = buildSplitWorkout({ part, abs: true, calves: true, calfSets: 3, equipment: ["bodyweight"], level: "beginner", goal: "muscle", minutes: 20, library, today, seed: 12345 });
      expect(built, part).not.toBeNull();
      if (part === "Mobility") expect(built?.workout.warmup).toEqual([]);
      else if (built) checkWarmup(built.workout, ["bodyweight"], "beginner");
    }
  });
});
