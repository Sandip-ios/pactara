import { beforeEach, describe, expect, it } from "vitest";
import { groundTextRead, importDayLine, importedWorkoutItem, importSummaryLine, importWorkoutStats, isCurrentImportResult, readRounds, shapeImportResult, withRounds, workoutsToSave, type ImportResult } from "../instagram-import";
import { importReveal } from "../import-reveal";
import { blocksOf, cleanCircuits } from "../workout-circuit";
import { clearPendingInstagramImport, getPendingInstagramImport, getPendingInstagramRounds, setPendingInstagramImport } from "../pending-instagram-import";

const ex = (name: string, circuit: number, more: object = {}) => ({ day: 1, name, sets: 1, reps: "20 sec", restSeconds: 10, circuit, ...more });
const group = (more: object = {}) => ({ number: 1, evidence: "3 rounds", rounds: 3, restBetween: 10, restAfterRound: null, ...more });
const reel = (exercises: object[], circuits: object[]) => shapeImportResult({ kind: "workout", title: "Full Body Tabata", exercises, circuits });
const six = ["A", "B", "C", "D", "E", "F"].map((n) => ex(n, 1));

describe("circuits from a reel", () => {
  it("six different exercises, 20 seconds each with 10 rest, are one circuit with 1 round", () => {
    const r = reel(six.map((e, i) => ({ ...e, restSeconds: i < 5 ? 10 : null })), [group({ rounds: 1 })]);
    expect(blocksOf(r.exercises)).toHaveLength(1);
    expect(r.exercises[5]).toMatchObject({ sets: 1, restSeconds: 10, circuit: { id: "c1", rounds: 1, restAfterRound: 10 } });
    expect(importWorkoutStats(r.exercises)).toEqual({ exercises: 6, sets: 6, minutes: 3 });
    expect(importWorkoutStats(withRounds(r, { c1: 3 }).exercises)).toEqual({ exercises: 6, sets: 18, minutes: 9 });
  });
  it("a number the reel does not give is 1", () => expect(reel(six, [group({ rounds: null })]).exercises[0]?.circuit?.rounds).toBe(1));
  it("no reason, no circuit; and a circuit of one is a normal exercise", () => {
    expect(reel(six, [group({ evidence: "" })]).exercises.every((e) => !e.circuit)).toBe(true);
    expect(reel(six, []).exercises.every((e) => !e.circuit)).toBe(true);
    expect(reel([ex("A", 1), ex("B", 0)], [group()]).exercises.every((e) => !e.circuit)).toBe(true);
  });
  it("normal exercises before it stay normal, and several circuits stay apart", () => {
    const r = reel([ex("A", 0, { sets: 4, reps: "8" }), ex("B", 1), ex("C", 1), ex("D", 2), ex("E", 2)], [group(), group({ number: 2, rounds: 4 })]);
    expect(blocksOf(r.exercises).map((b) => (b.type === "circuit" ? b.circuit.rounds : b.item.sets))).toEqual([4, 3, 4]);
    expect(withRounds(r, { c2: 2 }).exercises.map((e) => e.sets)).toEqual([4, 3, 3, 2, 2]);
  });
  it("days keep their own circuits and their own rounds", () => {
    const r = reel([ex("A", 1), ex("B", 1), ex("C", 1, { day: 2 }), ex("D", 1, { day: 2 })], [group()]);
    expect(r.days?.map((d) => d.exercises.map((e) => e.circuit?.id))).toEqual([["c1", "c1"], ["c2", "c2"]]);
    const chosen = withRounds(r, { c2: 5 });
    expect(workoutsToSave(chosen).map((w) => w.exercises[0]?.sets)).toEqual([3, 5]);
    expect(importDayLine(chosen.days![1]!)).toContain("2 exercises · 5 rounds");
  });
  it("what is saved has the circuit with the chosen rounds", () => {
    const [w] = workoutsToSave(withRounds(reel(six, [group()]), { c1: 4 }));
    const items = cleanCircuits(w!.exercises.map((e) => importedWorkoutItem(e, e.name)));
    expect(items[0]).toEqual({ exerciseId: "A", sets: 4, reps: "20 sec", seconds: 20, restSeconds: 10, circuit: { id: "c1", rounds: 4, restAfterRound: 10 } });
  });
  it("the dark screen and the public page say the rounds", () => {
    const r = reel(six, [group()]);
    expect(importReveal(r).numbers).toEqual([{ value: 6, label: "exercises" }, { value: 3, label: "rounds" }]);
    expect(importReveal(r).rows[0]).toMatchObject({ value: "20 sec" });
    expect(importSummaryLine(r)).toBe("6 exercises · 3 rounds");
  });
  it("read from the text only: the words must really be there", () => {
    const raw = { kind: "workout", title: "x", complete: true, exercises: ["Squat", "Lunge"].map((name) => ({ ...ex(name, 1), evidence: name, source: "caption" })), circuits: [group({ evidence: "repeat 3x" })] };
    const words = (caption: string) => shapeImportResult(groundTextRead(raw, { caption, transcript: "" }).raw).exercises.filter((e) => e.circuit).length;
    expect(words("Squat, Lunge, repeat 3x")).toBe(2);
    expect(words("Squat, Lunge")).toBe(0);
  });
  it("results from before circuits are read again, and still open as normal workouts", () => {
    const old = { ...reel(six, []), version: 7 } as ImportResult;
    expect(isCurrentImportResult(old)).toBe(false);
    expect(isCurrentImportResult({ ...old, version: 8 })).toBe(true);
    expect(withRounds(old, { c1: 3 })).toEqual(old);
  });
});

describe("chosen rounds", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) } });
  });
  it("only numbers from 1 to 20 by circuit id", () => expect(readRounds({ c1: 3, c2: 99, c3: "4", other: 2, c4: 0 })).toEqual({ c1: 3, c2: 20, c4: 1 }));
  it("wait with the reel through sign-up and go with it", () => {
    setPendingInstagramImport("ABCDEFG", { c1: 4 });
    expect(getPendingInstagramImport()).toBe("ABCDEFG");
    expect(getPendingInstagramRounds("ABCDEFG")).toEqual({ c1: 4 });
    expect(getPendingInstagramRounds("OTHERREEL")).toEqual({});
    clearPendingInstagramImport();
    expect(getPendingInstagramRounds("ABCDEFG")).toEqual({});
  });
});
