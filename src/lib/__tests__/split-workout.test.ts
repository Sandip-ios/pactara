import { describe, expect, it } from "vitest";
import raw from "./fixtures/match-library.json";
import {
  DAILY_CHIPS, HOME_STORY_GROUPS,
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
// The one setup the library can't build at all: fewer than three arm moves a beginner can do with no equipment.
const CANNOT_BUILD = new Set(["Arms|bodyweight|beginner"]);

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
      const tag = `${part}|${eq}|${level}`;
      const plain = buildSplitWorkout(input({ part, equipment: [eq], level, minutes, abs: false, calves: false }));
      const built = buildSplitWorkout(input({ part, equipment: [eq], level, minutes }));
      if (CANNOT_BUILD.has(tag)) { expect(built, tag).toBeNull(); continue; }
      expect(built, tag).not.toBeNull();
      const moves = built!.workout.moves;
      // Same count as their time gives without the extras (the extras fill it when the part itself runs short).
      expect(moves.length, tag).toBe(Math.min(EXERCISE_COUNT[minutes], plain!.workout.moves.length + 3));
      expect(moves.length, tag).toBeGreaterThanOrEqual(plain!.workout.moves.length);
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
  });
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
