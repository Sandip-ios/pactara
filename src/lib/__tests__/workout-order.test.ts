import { describe, expect, it } from "vitest";
import raw from "./fixtures/match-library.json";
import { finishPayload, mainExercises, setCounts, toggleWarmupDone, warmupDoseLine, warmupExercises, type ActiveWorkout, type LiveExercise } from "../active-workout";
import { dailyCounts, dailyMain, dailyStoryCoverId, dailyStoryMeta, dailyViewerMeta, dailyWarmup, dailyWorkoutSeed } from "../daily-workout";
import { uncheckedSets } from "../new-workout-logger";
import { PART_MUSCLES, type SplitPart } from "../training-split";
import { weekWarmup } from "../week-view";
import { runningSnapshot } from "../widget-running";
import {
  MAIN_LABEL, SPLIT_PART_FOCUS, WARMUP_LABEL, buildMatches, buildSplitWorkout, compoundFirst, isCompound, moveGroup, orderMoves, warmupCardLine,
  type FocusKey, type MatchExercise, type MatchMove, type SplitBuildInput,
} from "../workout-match";

const library: MatchExercise[] = (raw as Omit<MatchExercise, "custom" | "imageStart" | "imagePeak" | "imageBg">[]).map((e) => ({ ...e, custom: false, imageStart: null, imagePeak: null, imageBg: null }));
const PARTS = (Object.keys(PART_MUSCLES) as SplitPart[]).filter((p) => p !== "Mobility");
const MIXED: SplitPart[] = ["Chest & Back", "Upper", "Push", "Pull", "Shoulders & Arms", "Chest & Triceps", "Back & Biceps", "Full Body", "Lower", "Legs"];
const ONE: SplitPart[] = ["Chest", "Back", "Shoulders", "Arms", "Quads", "Hamstrings", "Glutes"];
const input = (o: Partial<SplitBuildInput>): SplitBuildInput => ({
  part: "Upper", abs: true, calves: true, calfSets: 3, equipment: ["gym"], level: "intermediate", goal: "muscle", minutes: 60, library, today: "2026-12-25", seed: dailyWorkoutSeed("member-1", "2026-12-25"), ...o,
});
const names = (moves: readonly { name: string }[]) => moves.map((m) => m.name);
const move = (name: string, parts: string[], extra?: "calves" | "abs"): MatchMove => ({ exerciseId: name, name, parts, dose: { sets: 3, reps: "10", restSeconds: 90 }, ...(extra ? { extra } : {}) });

/** Real moves for a part, 3 to 10 of them: several days' workouts pooled, extras included. */
function pool(part: SplitPart): MatchMove[] {
  const seen = new Map<string, MatchMove>();
  for (let d = 1; d <= 6; d++) {
    const today = `2026-12-${String(d).padStart(2, "0")}`;
    const built = buildSplitWorkout(input({ part, today, seed: dailyWorkoutSeed("member-1", today), abs: d === 1, calves: d === 1 }));
    for (const m of built?.workout.moves ?? []) if (!seen.has(m.exerciseId) && (!m.extra || d === 1)) seen.set(m.exerciseId, m);
  }
  return [...seen.values()];
}
const isPlainTail = (m: MatchMove) => !m.extra && m.parts.length > 0 && (m.parts.every((p) => p.startsWith("calves_")) || m.parts.every((p) => p.startsWith("core_")));

describe("orderMoves on every split part with 3 to 10 moves", () => {
  for (const part of PARTS) {
    it(`${part}: keeps the moves, puts big lifts first and the extras last, and is stable`, () => {
      const focus = SPLIT_PART_FOCUS[part];
      const all = pool(part);
      expect(all.length, part).toBeGreaterThanOrEqual(10);
      for (let n = 3; n <= 10; n++) {
        const moves = all.slice(0, n);
        const out = orderMoves(moves, focus);
        const tag = `${part} with ${n}`;
        // The same moves, nothing picked or dropped.
        expect([...names(out)].sort(), tag).toEqual([...names(moves)].sort());
        // Stable: the same input gives the same order, and ordering again changes nothing.
        expect(names(orderMoves(moves, focus)), tag).toEqual(names(out));
        expect(names(orderMoves(out, focus)), tag).toEqual(names(out));
        // Extras (calf raise, then abs) are pinned to the end.
        const extras = out.filter((m) => m.extra);
        expect(out.slice(out.length - extras.length), tag).toEqual(extras);
        expect(extras.map((m) => m.extra), tag).toEqual([...extras.map((m) => m.extra)].sort((a, b) => Number(a === "abs") - Number(b === "abs")));
        // Big lifts come before every small move.
        const lifts = out.filter((m) => !m.extra && !isPlainTail(m));
        const firstSmall = lifts.findIndex((m) => !isCompound(m));
        if (firstSmall >= 0) expect(lifts.slice(firstSmall).some(isCompound), tag).toBe(false);
        // A plain calf or abs move among other lifts waits behind them.
        if (lifts.length) {
          const lastLift = out.lastIndexOf(lifts[lifts.length - 1]!);
          for (const m of out.filter(isPlainTail)) expect(out.indexOf(m), tag).toBeGreaterThan(lastLift);
        }
      }
    });
  }

  it.each(MIXED)("%s: the groups take turns among the big lifts and the named group leads", (part) => {
    const focus = SPLIT_PART_FOCUS[part];
    const all = pool(part);
    for (let n = 3; n <= 10; n++) {
      const out = orderMoves(all.slice(0, n), focus).filter((m) => !m.extra && !isPlainTail(m));
      for (const tier of [out.filter(isCompound), out.filter((m) => !isCompound(m))]) {
        const groups = tier.map((m) => moveGroup(m, focus) ?? "other");
        for (let i = 1; i < groups.length; i++) {
          // Two in a row from one group only once every other group has run out.
          if (groups[i] === groups[i - 1]) expect(groups.slice(i).every((g) => g === groups[i]), `${part} with ${n}: ${groups.join(" ")}`).toBe(true);
        }
      }
      // The first group in the part's name leads whenever it has a big lift.
      const big = out.filter(isCompound);
      const order = [...new Set(big.map((m) => moveGroup(m, focus) ?? "other"))];
      const leader = ["chest", "back", "shoulders", "push", "pull", "quads", "posterior", "legs", "arms", "biceps", "triceps", "other"].find((g) => order.includes(g) && g === moveGroup(big.find((m) => moveGroup(m, focus) === g)!, focus));
      if (big.length && part === "Chest & Back" && order.includes("chest")) expect(moveGroup(big[0]!, focus), `${part} with ${n}`).toBe("chest");
      if (big.length && part === "Back & Biceps" && order.includes("back")) expect(moveGroup(big[0]!, focus), `${part} with ${n}`).toBe("back");
      expect(leader, `${part} with ${n}`).toBeDefined();
    }
  });

  it.each(ONE)("%s: no taking turns, its own big lifts first and the small moves after", (part) => {
    const focus = SPLIT_PART_FOCUS[part];
    const all = pool(part);
    for (let n = 3; n <= 10; n++) {
      const out = orderMoves(all.slice(0, n), focus).filter((m) => !m.extra && !isPlainTail(m));
      const big = out.filter(isCompound);
      const own = big.map((m) => moveGroup(m, focus) !== null);
      // Own lifts, then borrowed ones: never a borrowed lift before one of its own.
      expect(own.join(), `${part} with ${n}`).toBe([...own].sort((a, b) => Number(b) - Number(a)).join());
    }
  });
});

describe("orderMoves, by hand", () => {
  it("Chest & Back starts on a big chest lift, then alternates chest and back", () => {
    const moves = [
      move("Barbell Row", ["back_lats", "back_upper"]), move("Pull-Up", ["back_lats"]), move("Bench Press", ["chest_middle"]), move("Incline Dumbbell Press", ["chest_upper"]),
      move("Cable Fly", ["chest_middle"]), move("Face Pull", ["back_upper", "traps_lower"]), move("Dumbbell Shrug", ["traps_upper"]),
    ];
    // Today the back moves lead because they cover more.
    expect(names(compoundFirst(moves)).slice(0, 2)).toEqual(["Barbell Row", "Pull-Up"]);
    expect(names(orderMoves(moves, ["chest", "back"]))).toEqual(["Bench Press", "Barbell Row", "Incline Dumbbell Press", "Pull-Up", "Cable Fly", "Face Pull", "Dumbbell Shrug"]);
  });
  it("when a group runs out the rest follow in order", () => {
    const moves = [move("Bench Press", ["chest_middle"]), move("Dumbbell Bench Press", ["chest_middle"]), move("Dip", ["chest_lower"]), move("Barbell Row", ["back_upper"])];
    expect(names(orderMoves(moves, ["chest", "back"]))).toEqual(["Bench Press", "Barbell Row", "Dumbbell Bench Press", "Dip"]);
  });
  it("a move tagged for several groups goes with the one its name says", () => {
    const push: FocusKey[] = ["push"];
    expect(moveGroup(move("Bench Press", ["chest_middle", "delts_front", "triceps_lateral"]), push)).toBe("chest");
    expect(moveGroup(move("Overhead Press", ["delts_front", "triceps_lateral"]), push)).toBe("shoulders");
    expect(moveGroup(move("Rope Pushdown", ["triceps_lateral"]), push)).toBe("triceps");
    expect(names(orderMoves([move("Rope Pushdown", ["triceps_lateral"]), move("Overhead Press", ["delts_front", "triceps_lateral"]), move("Lateral Raise", ["delts_side"]), move("Bench Press", ["chest_middle", "delts_front", "triceps_lateral"])], push)))
      .toEqual(["Bench Press", "Overhead Press", "Rope Pushdown", "Lateral Raise"]);
  });
  it("pins a split day's calves and abs, and a plain calf or abs move, to the end", () => {
    const moves = [
      move("Standing Calf Raise", ["calves_gastroc"], "calves"), move("Crunch", ["core_rectus"]), move("Seated Calf Raise", ["calves_soleus"]), move("Leg Curl", ["hamstrings_curl"]),
      move("Back Squat", ["quads_lateralis", "glutes_max"]), move("Plank", ["core_transverse"], "abs"), move("Romanian Deadlift", ["hamstrings_hinge", "glutes_max"]),
    ];
    expect(names(orderMoves(moves, ["legs_split"]))).toEqual(["Back Squat", "Romanian Deadlift", "Leg Curl", "Seated Calf Raise", "Crunch", "Standing Calf Raise", "Plank"]);
    // A core-only workout has nothing to wait behind.
    expect(names(orderMoves([move("Crunch", ["core_rectus"]), move("Side Plank", ["core_obliques"])], ["core"]))).toEqual(["Crunch", "Side Plank"]);
  });
  it("leaves Mobility in the order it always had", () => {
    const built = buildSplitWorkout(input({ part: "Mobility" }))!;
    expect(orderMoves(built.workout.moves, built.workout.focus)).toEqual(compoundFirst(built.workout.moves));
    expect(built.workout.warmup).toEqual([]);
  });
});

describe("the same member and day", () => {
  it("get the same workout in the same order, and the picks are the ones the builder made", () => {
    for (const part of PARTS) {
      const a = buildSplitWorkout(input({ part }))!;
      const b = buildSplitWorkout(input({ part }))!;
      expect(names(dailyMain(a.workout)), part).toEqual(names(dailyMain(b.workout)));
      expect([...names(dailyMain(a.workout))].sort(), part).toEqual([...names(a.workout.moves)].sort());
      expect(dailyMain(a.workout).slice(-3).map((m) => m.extra), part).toEqual(["calves", "abs", "abs"]);
    }
  });
});

describe("a warm-up is not an exercise", () => {
  const w = buildSplitWorkout(input({ part: "Chest & Back" }))!.workout;
  it("every count leaves the warm-up out and they all agree", () => {
    expect(dailyWarmup(w).length).toBeGreaterThan(0);
    const { exercises, sets } = dailyCounts(w);
    expect(exercises).toBe(w.moves.length);
    expect(sets).toBe(w.totalSets);
    expect(dailyMain(w).some((m) => dailyWarmup(w).some((x) => x.exerciseId === m.exerciseId))).toBe(false);
    // Home tile and story card ("N moves"), the viewer line and the week page ("See all N") read the same number.
    expect(dailyStoryMeta(w)).toBe(`60 min · ${exercises} moves`);
    expect(dailyViewerMeta({ focus: w.focus, title: "Chest & Back", equipment: "Full gym", workout: w })).toBe(`${exercises} exercises · ${sets} sets · 60 min · Full gym`);
    // Workout Match counts the same way.
    const match = buildMatches({ focus: ["chest", "back"], equipment: ["gym"], level: "intermediate", goal: "muscle", minutes: 60, library, history: [], today: "2026-12-25" }).workouts[0]!;
    expect(dailyCounts(match)).toEqual({ exercises: match.moves.length, sets: match.totalSets });
  });
  it("the cover starts on a main lift, never a warm-up", () => {
    const first = dailyMain(w)[0]!.exerciseId;
    expect(dailyStoryCoverId(w, () => true)).toBe(first);
  });
  it("words the labels and the combined card", () => {
    expect(WARMUP_LABEL).toBe("Warm-up · 5 min");
    expect(MAIN_LABEL).toBe("The workout · Big moves first");
    expect(warmupCardLine(2)).toBe("2 moves · 5 min");
    expect(warmupCardLine(1)).toBe("1 move · 5 min");
    const tile = (name: string) => ({ id: name, name, dose: "1 × 10", image: `${name}.png`, bg: null });
    expect(weekWarmup([tile("Bird-Dog"), tile("Superman")])).toEqual({ title: "Warm-up", line: "2 moves · 5 min", art: [{ image: "Bird-Dog.png", bg: null, fill: true }, { image: "Superman.png", bg: null, fill: true }] });
    expect(weekWarmup([tile("Bird-Dog")])?.line).toBe("1 move · 5 min");
    expect(weekWarmup([])).toBeNull();
    expect(weekWarmup(undefined)).toBeNull();
  });
  it("fills floor drawings only when the card has two, whatever the hyphen or spacing", () => {
    const art = (names: string[]) => weekWarmup(names.map((name) => ({ id: name, name, dose: "1 × 10", image: `${name}.png`, bg: null })))!.art;
    expect(art(["Bird Dog", "Cat - Cow"]).map((a) => a.fill)).toEqual([true, true]);
    expect(art(["Arm Circles", "Band Pull-Apart"]).map((a) => a.fill)).toEqual([false, false]);
    expect(art(["Superman"]).map((a) => a.fill)).toEqual([false]);
  });
});

describe("the logger", () => {
  const set = (done: boolean, reps = 10) => ({ id: `s-${Math.random()}`, weight: 20, reps, seconds: null, done, doneAt: done ? "2026-12-25T10:00:00.000Z" : null, pr: false });
  const ex = (key: string, o: Partial<LiveExercise> = {}): LiveExercise => ({
    key, exerciseId: key, name: key, equipment: "barbell", logType: "reps", primary: [], imageStart: null, loadable: true, minutes: false, restSeconds: 90, notes: "", tip: null, target: null, last: null, best: null, sets: [set(false), set(false)], ...o,
  });
  const workout = (exercises: LiveExercise[]): ActiveWorkout => ({ v: 1, id: "w", sessionId: null, title: "Chest & Back", workoutId: null, groupId: null, startedAt: 0, unit: "kg", plan: null, untracked: [], exercises, focusKey: null, rest: null });
  const warm = (key: string, done = false) => ex(key, { warmup: true, equipment: "bodyweight", loadable: false, restSeconds: 15, sets: [{ ...set(done), weight: null }] });

  it("a workout running from before the update has no warm-up block and keeps every set", () => {
    // Started the old way: the warm-ups are plain exercises carrying the "Warm-up" tip, with no flag.
    const old = workout([ex("Bird-Dog", { authorTip: "Warm-up", sets: [set(true)] }), ex("Bench Press", { sets: [set(true), set(false)] })]);
    expect(warmupExercises(old)).toEqual([]);
    expect(mainExercises(old)).toHaveLength(2);
    expect(setCounts(old)).toEqual({ done: 2, total: 3 });
    expect(uncheckedSets(old)).toBe(1);
    expect(finishPayload(old).map((e) => e.exerciseId)).toEqual(["Bird-Dog", "Bench Press"]);
    expect(runningSnapshot(old).exerciseCount).toBe(2);
  });
  it("finishing with the warm-ups unchecked asks nothing and saves only the exercises", () => {
    const w = workout([warm("Bird-Dog"), warm("Superman"), ex("Bench Press", { sets: [set(true), set(true)] })]);
    expect(uncheckedSets(w)).toBe(0);
    const { done, total } = setCounts(w);
    expect(done).toBe(total);
    expect(finishPayload(w).map((e) => e.exerciseId)).toEqual(["Bench Press"]);
    expect(runningSnapshot(w)).toMatchObject({ exerciseCount: 1, exerciseName: "Bench Press" });
  });
  it("ticked warm-ups are not sets: they are left out of what is saved", () => {
    const w = workout([warm("Bird-Dog", true), ex("Bench Press", { sets: [set(true), set(false)] })]);
    expect(setCounts(w)).toEqual({ done: 1, total: 2 });
    expect(finishPayload(w)).toHaveLength(1);
    expect(finishPayload(w)[0]!.sets).toHaveLength(1);
  });
  it("only the warm-up ticked is not a finished workout", () => {
    const w = workout([warm("Bird-Dog", true), warm("Superman", true), ex("Bench Press")]);
    expect(finishPayload(w)).toEqual([]);
  });
  it("ticking a warm-up starts no rest and marks no personal best", () => {
    const w = workout([warm("Bird-Dog"), ex("Bench Press")]);
    const ticked = toggleWarmupDone(w, "Bird-Dog", "2026-12-25T10:00:00.000Z");
    expect(ticked.rest).toBeNull();
    expect(ticked.exercises[0]!.sets.every((s) => s.done && !s.pr)).toBe(true);
    expect(toggleWarmupDone(ticked, "Bird-Dog", "x").exercises[0]!.sets.every((s) => !s.done && s.doneAt === null)).toBe(true);
    // Never touches an exercise.
    expect(toggleWarmupDone(w, "Bench Press", "x")).toEqual(w);
    expect(warmupDoseLine(w.exercises[0]!)).toBe("10 reps");
    expect(warmupDoseLine(ex("Dead Hang", { logType: "timed", sets: [{ ...set(false), reps: null, seconds: 30 }] }))).toBe("30 sec");
  });
});
