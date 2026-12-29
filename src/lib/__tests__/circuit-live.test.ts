import { describe, expect, it } from "vitest";
import { doneTemplate, emptySet, finishPayload, liveExercises, setCounts, withPrs, type ActiveWorkout } from "../active-workout";
import {
  addRound, canRemoveLastRound, circuitIsDone, currentRound, isTimedCircuit, liveCircuit, pauseRun, removeLastRound, removeLive, resumeRun, skipRun, startCircuit, startSingle, storedRun, swapLive, tickRun,
  timerView, toggleCircuitSet, type RunPhase,
} from "../circuit-live";
import type { LibraryExercise } from "../exercise-library";
import type { Circuit } from "../workout-circuit";

const lib = new Map(["A", "B", "C", "N"].map((id) => [id, { id, name: `Move ${id}`, equipment: "bodyweight", logType: "reps", primary: [], imageStart: null, category: "strength" } as unknown as LibraryExercise]));
type Item = { exerciseId: string; reps: string; restSeconds?: number };
const start = (items: Item[], rounds: number, restAfterRound: number): ActiveWorkout => {
  const circuit: Circuit = { id: "c1", rounds, restAfterRound };
  const exercises = liveExercises(items.map((i) => ({ ...i, sets: rounds, circuit })), lib, { unit: "lb", byExercise: {} })!;
  return { v: 1, id: "w", sessionId: null, title: "T", workoutId: null, groupId: null, startedAt: 0, unit: "lb", plan: null, untracked: [], exercises, focusKey: null, rest: null };
};
const timed = (rounds = 2) => start([{ exerciseId: "A", reps: "20 sec", restSeconds: 10 }, { exerciseId: "B", reps: "20 sec", restSeconds: 10 }], rounds, 30);
const block = (w: ActiveWorkout) => liveCircuit(w, "c1")!;
const doneOf = (w: ActiveWorkout) => w.exercises.map((e) => e.sets.map((s) => (s.done ? 1 : 0)).join("")).join(" ");
/** Looks at the clock every 100 ms from `from` to `to`, like the screen does. */
function run(w: ActiveWorkout, from: number, to: number, step = 100) {
  const log: string[] = [];
  for (let t = from; t <= to; t += step) {
    const r = tickRun(w, t, t - step);
    w = r.w;
    for (const e of r.entered) log.push(`${t / 1000}:${e}${w.circuitRun && e !== "done" ? ` r${w.circuitRun.round + 1} ${w.circuitRun.exKey === w.exercises[0]!.key ? "A" : "B"}` : ""}`);
  }
  return { w, log };
}

describe("a timed circuit", () => {
  it("does not start by itself", () => {
    const w = timed();
    expect(isTimedCircuit(block(w).items)).toBe(true);
    expect(tickRun(w, 60_000, 59_900)).toEqual({ w, entered: [] });
    expect(timerView(block(w), null, 0)).toMatchObject({ left: "Round 1 of 2", title: "Move A", sub: "20 sec, then 10 sec rest", big: "2:10" });
  });
  it("runs get ready, work, rest, work, rest after the round, and no rest at the very end", () => {
    const { w, log } = run(startCircuit(timed(), "c1", 0), 0, 140_000);
    expect(log).toEqual(["5:work r1 A", "25:rest r1 B", "35:work r1 B", "55:roundRest r2 A", "85:work r2 A", "105:rest r2 B", "115:work r2 B", "135:done"]);
    expect(doneOf(w)).toBe("11 11");
    expect(circuitIsDone(w, block(w))).toBe(true);
    expect(w.circuitRun).toBeNull();
    expect(finishPayload(w).map((e) => [e.exerciseId, e.circuit?.rounds, e.sets.map((s) => [s.reps, s.seconds])])).toEqual([["A", 2, [[null, 20], [null, 20]]], ["B", 2, [[null, 20], [null, 20]]]]);
  });
  it("does not drift when the clock is looked at irregularly", () => {
    const { log } = run(startCircuit(timed(), "c1", 0), 0, 140_000, 730);
    expect(log[log.length - 1]).toBe(`${(Math.ceil(135_000 / 730) * 730) / 1000}:done`);
  });
  it("pause keeps the time that was left, and resume goes on from it", () => {
    let w = run(startCircuit(timed(), "c1", 0), 0, 12_000).w;
    w = pauseRun(w, 12_000);
    expect(w.circuitRun).toMatchObject({ phase: "work", endsAt: null, leftMs: 13_000 });
    expect(tickRun(w, 90_000, 12_000).w).toBe(w);
    const { log } = run(resumeRun(w, 100_000), 100_000, 113_000);
    expect(log).toEqual(["113:rest r1 B"]);
  });
  it("skipping an exercise does not mark it done; skipping get ready or rest goes straight on", () => {
    let w = skipRun(startCircuit(timed(), "c1", 0), 1000);
    expect(w.circuitRun).toMatchObject({ phase: "work", round: 0, endsAt: 21_000 });
    w = skipRun(w, 5000);
    expect(w.circuitRun?.phase).toBe("rest");
    w = skipRun(w, 6000);
    expect(w.circuitRun).toMatchObject({ phase: "work", exKey: w.exercises[1]!.key });
    expect(doneOf(w)).toBe("00 00");
  });
  it("skipping while paused stays paused", () => {
    const w = skipRun(pauseRun(startCircuit(timed(), "c1", 0), 1000), 9000);
    expect(w.circuitRun).toMatchObject({ phase: "work", endsAt: null, leftMs: 20_000 });
  });
  it("skipping the last exercise ends the circuit with that set open", () => {
    let w = startCircuit(timed(1), "c1", 0);
    for (let i = 0; i < 4; i++) w = skipRun(w, 1000);
    expect(w.circuitRun).toBeNull();
    expect(circuitIsDone(w, block(w))).toBe(true);
    expect(setCounts(w)).toEqual({ done: 0, total: 2 });
    expect(finishPayload(w)).toEqual([]);
  });
  it("never runs on in the background: after a gap it is paused where it was", () => {
    const w = run(startCircuit(timed(), "c1", 0), 0, 10_000).w;
    const r = tickRun(w, 300_000, 10_000);
    expect(r.entered).toEqual([]);
    expect(r.w.circuitRun).toMatchObject({ phase: "work", endsAt: null, leftMs: 15_000 });
    expect(doneOf(r.w)).toBe("00 00");
    expect(pauseRun(w, 300_000, 10_000).circuitRun?.leftMs).toBe(15_000);
  });
  it("comes back paused after the app was closed", () => {
    const w = pauseRun(run(startCircuit(timed(), "c1", 0), 0, 10_000).w, 10_000);
    const stored = JSON.parse(JSON.stringify(w)) as ActiveWorkout;
    expect(storedRun(stored.circuitRun)).toEqual(w.circuitRun);
    // Killed without a goodbye: the period starts over rather than counting work nobody saw.
    expect(storedRun(run(startCircuit(timed(), "c1", 0), 0, 10_000).w.circuitRun)).toMatchObject({ phase: "work", endsAt: null, leftMs: 20_000 });
  });
  it("each side: one side, a cue, the other side, then the set is done", () => {
    const w = start([{ exerciseId: "A", reps: "20 sec each" }, { exerciseId: "B", reps: "20 sec" }], 1, 0);
    const { log } = run(startCircuit(w, "c1", 0), 0, 70_000);
    expect(log).toEqual(["5:work r1 A", "25:switch r1 A", "28:work r1 A", "48:work r1 B", "68:done"]);
    const half = run(startCircuit(w, "c1", 0), 0, 30_000).w;
    expect(doneOf(half)).toBe("0 0");
  });
  it("only what was done is saved, with the rounds that were really done", () => {
    const w = run(startCircuit(timed(3), "c1", 0), 0, 60_000).w;
    expect(finishPayload(w).map((e) => [e.circuit, e.restSeconds, e.sets.length])).toEqual([[{ id: "c1", rounds: 1, restAfterRound: 30 }, 10, 1], [{ id: "c1", rounds: 1, restAfterRound: 30 }, 10, 1]]);
    expect(doneTemplate(w)[0]).toMatchObject({ sets: 1, seconds: 20, circuit: { rounds: 1 } });
  });
  it("a round added at the end is where Start goes on", () => {
    const w = addRound(run(startCircuit(timed(1), "c1", 0), 0, 60_000).w, "c1", emptySet);
    expect(circuitIsDone(w, block(w))).toBe(false);
    expect(startCircuit(w, "c1", 0).circuitRun).toMatchObject({ round: 1, exKey: w.exercises[0]!.key });
  });
  it("the card's words", () => {
    const work = run(startCircuit(timed(), "c1", 0), 0, 11_000).w;
    expect(timerView(block(work), work.circuitRun!, 11_000)).toMatchObject({ label: "Work", big: "0:14", left: "Round 1 of 2", right: "Exercise 1 of 2", sub: "Next: Move B, after 10 sec rest", skip: "Skip" });
    const rest = run(startCircuit(timed(), "c1", 0), 0, 60_000).w;
    expect(timerView(block(rest), rest.circuitRun!, 60_000)).toMatchObject({ label: "Rest", big: "0:25", left: "Round 1 done", right: "1 round left", title: "Catch your breath", sub: "Next: Round 2, starting with Move A", skip: "Skip rest", list: "Next round", segments: ["done", "todo"] });
  });
});

describe("a circuit with reps", () => {
  const reps = (rest?: number) => start([{ exerciseId: "A", reps: "15", ...(rest ? { restSeconds: rest } : {}) }, { exerciseId: "B", reps: "10 each", ...(rest ? { restSeconds: rest } : {}) }], 3, 60);
  const check = (w: ActiveWorkout, ex: number, round: number, now = 0) => toggleCircuitSet(w, w.exercises[ex]!.key, w.exercises[ex]!.sets[round]!.id, now, withPrs);
  it("any order; the rest starts after the last one, and the next round opens with what was used", () => {
    let w = reps();
    w = { ...w, exercises: w.exercises.map((e, i) => (i ? e : { ...e, sets: e.sets.map((s, r) => (r ? s : { ...s, weight: 25, reps: 14 })) })) };
    w = check(w, 1, 0);
    expect(w.rest).toBeNull();
    expect(currentRound(w.exercises, 3)).toBe(0);
    w = check(w, 0, 0, 5000);
    expect(w.rest).toMatchObject({ total: 60, endsAt: 65_000 });
    expect(currentRound(w.exercises, 3)).toBe(1);
    expect(w.exercises[0]!.sets[1]).toMatchObject({ weight: 25, reps: 14, done: false });
  });
  it("rest between exercises uses the same bar", () => expect(check(reps(20), 0, 0).rest).toMatchObject({ total: 20 }));
  it("no rest after the last round, and correcting an old round starts none", () => {
    let w = reps();
    for (const r of [0, 1]) for (const e of [0, 1]) w = check(w, e, r);
    w = { ...check(w, 0, 2), rest: null };
    w = check(check(w, 0, 0), 0, 0);
    expect(w.rest).toBeNull();
    w = check(w, 1, 2);
    expect(w.rest).toBeNull();
    expect(circuitIsDone(w, block(w))).toBe(true);
  });
  it("a timed exercise in a mix has its own start, checks itself off and then the round's rest runs", () => {
    let w = start([{ exerciseId: "A", reps: "15" }, { exerciseId: "B", reps: "30 sec" }], 2, 45);
    expect(isTimedCircuit(w.exercises)).toBe(false);
    w = check(w, 0, 0);
    w = run(startSingle(w, w.exercises[1]!.key, 0, 0), 0, 30_000).w;
    expect(w.circuitRun).toBeNull();
    expect(doneOf(w)).toBe("10 10");
    expect(w.rest).toMatchObject({ total: 45 });
  });
  it("rounds are added, and the last one goes only while nothing in it is checked", () => {
    let w = addRound(reps(), "c1", emptySet);
    expect(w.exercises.map((e) => [e.sets.length, e.circuit?.rounds])).toEqual([[4, 4], [4, 4]]);
    w = removeLastRound(w, "c1");
    expect(w.exercises.map((e) => e.sets.length)).toEqual([3, 3]);
    w = check(w, 0, 2);
    expect(canRemoveLastRound(block(w))).toBe(false);
    expect(removeLastRound(w, "c1")).toBe(w);
  });
  it("removing one of two leaves a normal exercise with its sets and the round's rest", () => {
    const w = removeLive(check(reps(), 0, 0), [reps().exercises[1]!.key]);
    expect(w.exercises).toHaveLength(2);
    const x = check(reps(), 0, 0);
    const left = removeLive(x, [x.exercises[1]!.key]).exercises;
    expect(left).toHaveLength(1);
    expect(left[0]).toMatchObject({ restSeconds: 60 });
    expect(left[0]).not.toHaveProperty("circuit");
    expect(left[0]!.sets[0]!.done).toBe(true);
  });
  it("a swapped exercise takes the same place, rest and rounds", () => {
    const w = reps(20);
    const other = start([{ exerciseId: "N", reps: "12" }, { exerciseId: "C", reps: "12" }], 1, 0).exercises[0]!;
    const next = swapLive(w, w.exercises[0]!.key, other).exercises[0]!;
    expect(next).toMatchObject({ exerciseId: "N", restSeconds: 20, circuit: { rounds: 3 } });
    expect(new Set(next.sets.map((s) => s.id)).size).toBe(3);
  });
});
