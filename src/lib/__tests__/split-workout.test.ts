import { describe, expect, it } from "vitest";
import raw from "./fixtures/match-library.json";
import {
  DAILY_CHIPS, HOME_STORY_GROUPS, dailyMoves,
} from "../daily-workout";
import {
  EXERCISE_COUNT, FOCUSES, SPLIT_PART_FOCUS, buildSplitWorkout, compoundFirst, focusTitle, isAbsMove, isCompound, isFocusKey, isStandingCalfRaise,
  partsForFocus, pickerFocus, type MatchEquipment, type MatchExercise, type MatchLevel, type MatchMinutes, type SplitBuildInput,
} from "../workout-match";
import { PART_MUSCLES, type SplitPart } from "../training-split";

// The public library the app ships (names, equipment, level) with the parts from the migrations.
const library: MatchExercise[] = (raw as Omit<MatchExercise, "custom" | "imageStart" | "imagePeak" | "imageBg">[]).map((e) => ({ ...e, custom: false, imageStart: null, imagePeak: null, imageBg: null }));
const byId = new Map(library.map((e) => [e.id, e]));
const PARTS = (Object.keys(PART_MUSCLES) as SplitPart[]).filter((p) => p !== "Mobility");
const EQUIPMENT: MatchEquipment[] = ["gym", "dumbbells", "kettlebells", "bands", "bodyweight"];
const LEVELS: MatchLevel[] = ["beginner", "intermediate"];
const input = (o: Partial<SplitBuildInput>): SplitBuildInput => ({
  part: "Upper", abs: true, calves: true, calfSets: 3, equipment: ["gym"], level: "intermediate", goal: "muscle", minutes: 60, library, today: "2026-12-25", seed: 12345, ...o,
});

describe("hidden split focuses", () => {
  it("are valid keys that never show in the picker or on Home's row", () => {
    for (const key of ["upper", "lower", "legs_split", "quads", "hamstrings", "mobility"]) {
      expect(isFocusKey(key)).toBe(true);
      expect(FOCUSES.some((f) => f.key === key)).toBe(false);
      expect((DAILY_CHIPS as string[]).includes(key)).toBe(false);
      expect((HOME_STORY_GROUPS as string[]).includes(key)).toBe(false);
    }
    expect(pickerFocus(["upper"])).toEqual(["chest", "back", "shoulders", "arms"]);
    expect(pickerFocus(["hamstrings"])).toEqual(["legs"]);
  });
  it("train the approved parts", () => {
    expect(partsForFocus(["upper"])).toEqual(["chest_upper", "chest_middle", "back_lats", "back_upper", "delts_side", "delts_rear", "biceps_long", "triceps_long"]);
    expect(partsForFocus(["lower"])).toEqual(["quads_rectus", "quads_lateralis", "quads_medialis", "hamstrings_hinge", "hamstrings_curl", "glutes_max", "glutes_medius"]);
    expect(partsForFocus(["legs_split"])).toEqual(partsForFocus(["lower"]));
    expect(partsForFocus(["lower"]).some((p) => p.startsWith("calves"))).toBe(false);
    expect(partsForFocus(["quads"])).toEqual(["quads_rectus", "quads_lateralis", "quads_medialis", "glutes_max"]);
    expect(partsForFocus(["hamstrings"])).toEqual(["hamstrings_hinge", "hamstrings_curl", "glutes_max", "glutes_medius"]);
  });
  it("map every part to keys whose workout is titled like the part", () => {
    expect(SPLIT_PART_FOCUS["Chest & Back"]).toEqual(["chest", "back"]);
    expect(SPLIT_PART_FOCUS["Shoulders & Arms"]).toEqual(["shoulders", "arms"]);
    expect(SPLIT_PART_FOCUS["Chest & Triceps"]).toEqual(["chest", "triceps"]);
    expect(SPLIT_PART_FOCUS["Back & Biceps"]).toEqual(["back", "biceps"]);
    expect(SPLIT_PART_FOCUS.Legs).toEqual(["legs_split"]);
    for (const part of PARTS) {
      if (part !== "Full Body") expect(focusTitle(SPLIT_PART_FOCUS[part])).toBe(part);
      const built = buildSplitWorkout(input({ part }));
      expect(built?.title).toBe(part);
      expect(built?.workout.name.startsWith(part)).toBe(true);
    }
  });
});

describe("buildSplitWorkout", () => {
  it("builds every part with every single equipment choice for beginners and intermediates", () => {
    for (const part of PARTS) for (const eq of EQUIPMENT) for (const level of LEVELS) for (const minutes of [20, 30, 45, 60] as MatchMinutes[]) {
      const tag = `${part}|${eq}|${level}|${minutes}`;
      const plain = buildSplitWorkout(input({ part, equipment: [eq], level, minutes, abs: false, calves: false }));
      const built = buildSplitWorkout(input({ part, equipment: [eq], level, minutes }));
      // Never empty or tiny: a part short on moves is topped up from its neighbors to the count for their time.
      expect(plain, tag).not.toBeNull();
      expect(built, tag).not.toBeNull();
      const moves = built!.workout.moves;
      expect(moves.length, tag).toBeGreaterThanOrEqual(Math.min(EXERCISE_COUNT[minutes], 5));
      expect(plain!.workout.moves.length, tag).toBeGreaterThanOrEqual(Math.min(EXERCISE_COUNT[minutes], 5));
      expect(moves.length, tag).toBe(EXERCISE_COUNT[minutes]);
      expect(plain!.workout.moves.length, tag).toBe(EXERCISE_COUNT[minutes]);
      // Borrowed moves stay inside their equipment and level.
      for (const m of [...moves, ...plain!.workout.moves]) {
        const e = byId.get(m.exerciseId)!;
        if (level === "beginner") expect(e.difficulty ?? "beginner", `${tag} ${e.name}`).toBe("beginner");
        else expect(e.difficulty ?? "beginner", `${tag} ${e.name}`).not.toBe("advanced");
        if (eq !== "gym") expect([ "bodyweight", { dumbbells: "dumbbell", kettlebells: "kettlebell", bands: "band", bodyweight: "bodyweight" }[eq] ], `${tag} ${e.name}`).toContain(e.equipment);
      }
      expect(moves.slice(-3).map((m) => m.extra), tag).toEqual(["calves", "abs", "abs"]);
      expect(new Set(moves.map((m) => m.exerciseId)).size, tag).toBe(moves.length);
      const [calf, abs1, abs2] = moves.slice(-3).map((m) => byId.get(m.exerciseId)!);
      // Calves: one standing raise with the calf sets, right before the abs.
      expect(isStandingCalfRaise(calf!), `${tag} ${calf!.name}`).toBe(true);
      expect(/seated|tandem|heel-to-toe|hold|donkey/i.test(calf!.name), tag).toBe(false);
      expect(moves.at(-3)!.dose.sets, tag).toBe(3);
      expect(moves.filter((m) => byId.get(m.exerciseId)!.parts.some((p) => p.startsWith("calves"))).length, tag).toBe(1);
      // Abs: two moves, placed last.
      expect(isAbsMove(abs1!) && isAbsMove(abs2!), `${tag} ${abs1!.name}, ${abs2!.name}`).toBe(true);
      expect(abs1!.parts.includes("core_rectus"), tag).toBe(true);
      expect(abs2!.parts.some((p) => p === "core_obliques" || p === "core_transverse"), tag).toBe(true);
      // The order survives the compound-first sort every screen applies.
      expect(compoundFirst(moves), tag).toEqual(moves);
      expect(moves.filter((m) => !isCompound(m)).slice(-3).map((m) => m.exerciseId), tag).toEqual(moves.slice(-3).map((m) => m.exerciseId));
      expect(built!.workout.totalSets, tag).toBe(moves.reduce((n, m) => n + m.dose.sets, 0));
      expect(built!.workout.warmup.some((w) => moves.some((m) => m.exerciseId === w.exerciseId)), tag).toBe(false);
    }
  }, 60_000);
  it("respects equipment and level, with the bodyweight raise as the fallback", () => {
    for (const eq of EQUIPMENT) for (const level of LEVELS) {
      const built = buildSplitWorkout(input({ part: "Lower", equipment: [eq], level }))!;
      for (const m of built.workout.moves.slice(-3)) {
        const e = byId.get(m.exerciseId)!;
        const allowed = eq === "gym" ? true : e.equipment === "bodyweight" || e.equipment === { dumbbells: "dumbbell", kettlebells: "kettlebell", bands: "band", bodyweight: "bodyweight" }[eq];
        expect(allowed, `${eq} ${e.name}`).toBe(true);
        if (level === "beginner") expect(e.difficulty ?? "beginner", e.name).toBe("beginner");
      }
    }
    const home = buildSplitWorkout(input({ part: "Lower", equipment: ["bodyweight"], level: "beginner" }))!;
    expect(["Bodyweight Calf Raise", "Single Leg Calf Raise"]).toContain(home.workout.moves.at(-3)!.name);
  });
  it("uses the calf sets it is given and adds only the extras asked for", () => {
    const four = buildSplitWorkout(input({ part: "Push", calfSets: 4, abs: false }))!;
    expect(isStandingCalfRaise(byId.get(four.workout.moves.at(-1)!.exerciseId)!)).toBe(true);
    expect(four.workout.moves.at(-1)!.dose.sets).toBe(4);
    expect(four.workout.moves.some((m) => isAbsMove(byId.get(m.exerciseId)!))).toBe(false);
    const absOnly = buildSplitWorkout(input({ part: "Push", calves: false }))!;
    expect(absOnly.workout.moves.slice(-2).every((m) => isAbsMove(byId.get(m.exerciseId)!))).toBe(true);
    expect(absOnly.workout.moves.some((m) => byId.get(m.exerciseId)!.parts.some((p) => p.startsWith("calves")))).toBe(false);
    expect(absOnly.workout.moves).toHaveLength(9);
    const none = buildSplitWorkout(input({ part: "Push", abs: false, calves: false }))!;
    expect(none.workout.moves).toHaveLength(9);
  });
  it("gives up isolation moves before any compound", () => {
    const plain = buildSplitWorkout(input({ part: "Pull", abs: false, calves: false }))!;
    const built = buildSplitWorkout(input({ part: "Pull" }))!;
    const isolations = plain.workout.moves.filter((m) => !isCompound(m)).length;
    const lost = plain.workout.moves.filter(isCompound).length - built.workout.moves.filter((m) => isCompound(m)).length;
    expect(lost).toBe(Math.max(0, 3 - isolations));
  });
  it("is the same for the same member and day, and changes with the day", () => {
    const a = buildSplitWorkout(input({ part: "Full Body" }))!;
    expect(buildSplitWorkout(input({ part: "Full Body" }))).toEqual(a);
    const sigs = new Set([1, 2, 3, 4, 5, 6].map((d) => buildSplitWorkout(input({ part: "Full Body", today: `2026-12-2${d}`, seed: 1000 + d }))!.workout.signature));
    expect(sigs.size).toBeGreaterThan(1);
  });
});

describe("extras stay last", () => {
  it("tops a thin part up from its neighbors", () => {
    const arms = buildSplitWorkout(input({ part: "Arms", equipment: ["bodyweight"], level: "beginner" }))!;
    expect(arms.workout.moves).toHaveLength(9);
    expect(arms.workout.moves.slice(0, 6).some((m) => /push[ -]?up|dip|row/i.test(m.name))).toBe(true);
    expect(arms.title).toBe("Arms");
  });
  it("keeps the calf raise and abs at the end even when a name reads like a compound lift", () => {
    const moves = [
      { name: "Dumbbell Curl", parts: ["biceps_long"] },
      { name: "Calf Press Raise On Leg Press", parts: ["calves_gastroc"], extra: "calves" as const },
      { name: "Dip Bar Knee Raise Press", parts: ["core_rectus"], extra: "abs" as const },
      { name: "Bench Press", parts: ["chest_middle", "triceps_long"] },
      { name: "Cable Press Crunch", parts: ["core_obliques"], extra: "abs" as const },
    ];
    expect(compoundFirst(moves).map((m) => m.name)).toEqual(["Bench Press", "Dumbbell Curl", "Calf Press Raise On Leg Press", "Dip Bar Knee Raise Press", "Cable Press Crunch"]);
    const built = buildSplitWorkout(input({ part: "Push" }))!;
    const renamed = built.workout.moves.map((m) => (m.extra ? { ...m, name: `${m.name} Dip Press` } : m));
    expect(compoundFirst(renamed).slice(-3).map((m) => m.extra)).toEqual(["calves", "abs", "abs"]);
    expect(dailyMoves({ ...built.workout, moves: renamed }).slice(-3).map((m) => m.extra)).toEqual(["calves", "abs", "abs"]);
  });
});

describe("mobility day", () => {
  it("is a gentle stretch round, never loaded", () => {
    for (const eq of EQUIPMENT) for (const level of LEVELS) {
      const built = buildSplitWorkout(input({ part: "Mobility", equipment: [eq], level }))!;
      expect(built.title).toBe("Mobility");
      expect(built.focus).toEqual(["mobility"]);
      const moves = built.workout.moves;
      expect(moves).toHaveLength(8);
      expect(new Set(moves.map((m) => m.exerciseId)).size).toBe(8);
      const text = moves.map((m) => m.name).join(" | ");
      for (const area of [/hip|90\/90|pigeon|lizard|butterfly|frog|figure-4|low lunge|happy baby|garland|adductor|greatest/i, /\bcat\b|child|spinal|spine|thread|cobra|sphinx|lat stretch|roll down|side bend|torso|knee-to-chest/i, /hamstring|forward fold|half split|downward|pyramid|straddle/i, /chest|shoulder|rear delt|triceps|cow face|puppy/i]) expect(area.test(text), text).toBe(true);
      for (const m of moves) {
        const e = byId.get(m.exerciseId)!;
        expect(e.category).toBe("stretching");
        expect(e.equipment === "bodyweight" || (e.equipment === "band" && (eq === "bands" || eq === "gym")), `${eq} ${e.name}`).toBe(true);
        expect(m.dose.sets).toBe(1);
        expect(m.dose.seconds).toBeGreaterThanOrEqual(30);
        expect(m.dose.seconds).toBeLessThanOrEqual(40);
      }
      expect(built.workout.warmup).toEqual([]);
    }
  });
});
