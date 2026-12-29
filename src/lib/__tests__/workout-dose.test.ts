import { describe, expect, it } from "vitest";
import { itemSeconds, timeDoseSeconds, workoutMinutes } from "../workout-dose";
import { importWorkoutStats, importedWorkoutItem, isCurrentImportResult, shapeImportResult, type ImportResult } from "../instagram-import";
import { itemsFromLoggedWorkout, itemsFromSnapshot, shareDescription, sharedMeta, snapshotOf, targetLine, withSourceRest } from "../workout-share";
import { workoutStats } from "../new-workout-view";
import { builderMinutes, savePayload } from "../new-workout-builder";
import { draftMeta } from "../workout-builder";

const reel = shapeImportResult({
  kind: "workout", title: "Six rounds",
  exercises: ["A", "B", "C", "D", "E", "F"].map((name, i) => ({ name, sets: 1, reps: "20 sec", restSeconds: i < 5 ? 10 : null })),
});
const items = reel.exercises.map((e) => importedWorkoutItem(e, `custom-${e.name}`));

describe("time doses", () => {
  it.each([["20 sec", 20], ["30s", 30], ["1 min", 60], ["45 seconds each", 45], ["1:30", 90], ["1 min 30 sec", 90], ["20–30 sec", 20], ["1.5 min", 90], ["hold 20 sec", 20]])("%s is %i seconds", (dose, seconds) => expect(timeDoseSeconds(dose)).toBe(seconds));
  it.each(["10-12", "10–12", "10 each", "to failure", "AMRAP", "8", "", "12 slow", "10 reps", "20 m", "0 sec", null, 12])("%s is not a time", (dose) => expect(timeDoseSeconds(dose)).toBeNull());
  it("a time saved beside a reps dose does not turn reps into time", () => {
    expect(itemSeconds({ reps: "10", seconds: 30 })).toBeNull();
    expect(itemSeconds({ reps: null, seconds: 30 })).toBe(30);
  });
});

describe("rest and length", () => {
  it("keeps rest only when the reel shows it", () => {
    expect(reel.exercises[0]?.restSeconds).toBe(10);
    expect(reel.exercises[5]).not.toHaveProperty("restSeconds");
    expect(items[0]).toEqual({ exerciseId: "custom-A", sets: 1, reps: "20 sec", seconds: 20, restSeconds: 10 });
  });
  it("six times 20 seconds with 10 between is 3 minutes on every screen", () => {
    expect(importWorkoutStats(reel.exercises).minutes).toBe(3);
    expect(workoutStats(items).minutes).toBe(3);
    expect(builderMinutes(items.map((i) => ({ ...i, reps: i.reps ?? "" })))).toBe(3);
    expect(draftMeta(items)).toBe("6 exercises · 6 sets · about 3 min");
    const snap = snapshotOf(items, () => "timed");
    expect(sharedMeta(snap)).toBe("6 exercises · 6 sets · about 3 min");
    expect(shareDescription(null, snap)).toContain("about 3 min");
  });
  it("one exercise in reps keeps today's estimate for the whole workout, and nothing shows 0", () => {
    expect(workoutMinutes([{ sets: 3, reps: "10-12" }, { sets: 1, reps: "20 sec" }])).toBe(10);
    expect(workoutMinutes([{ sets: 1, reps: "10 sec" }])).toBe(1);
    expect(workoutMinutes([])).toBe(0);
  });
  it("rest and time go through sharing and copying", () => {
    const snap = snapshotOf(items, () => "reps");
    expect(snap[0]).toMatchObject({ repsTarget: null, secondsTarget: 20, restSeconds: 10 });
    expect(targetLine(snap[0]!)).toBe("1 set · 20 sec");
    expect(itemsFromSnapshot(JSON.parse(JSON.stringify(snap)))).toEqual(items);
  });
  it("a Discover listing gets its rest back from the author's workout", () => {
    expect(withSourceRest([{ exerciseId: "a" }, { exerciseId: "b" }], [{ exerciseId: "a", sets: 1, restSeconds: 15 }, { exerciseId: "b", sets: 1 }])).toEqual([{ exerciseId: "a", restSeconds: 15 }, { exerciseId: "b" }]);
  });
  it("a reps exercise logged for time is copied as time", () => {
    expect(itemsFromLoggedWorkout([{ exerciseId: "squat", logType: "reps", sets: [{ reps: null, seconds: 20 }] }, { exerciseId: "row", logType: "reps", sets: [{ reps: 8, seconds: null }] }]))
      .toEqual([{ exerciseId: "squat", sets: 1, seconds: 20 }, { exerciseId: "row", sets: 1 }]);
  });
  it("editing the time in the builder saves the new time", () => {
    const p = savePayload({ workoutId: "w", name: "Six", equipment: null, items: [{ key: "k", exerciseId: "a", sets: 1, reps: "30 sec", tip: "", seconds: 20, restSeconds: 10 }] });
    expect(p.exercises[0]).toMatchObject({ reps: "30 sec", seconds: 30, restSeconds: 10 });
  });
});

it("a result cached before rest existed still works and is read again", () => {
  const old = { ...shapeImportResult({ kind: "workout", title: "Old", exercises: [{ name: "Row", sets: 3, reps: "10-12" }] }), version: 6 } as ImportResult;
  expect(isCurrentImportResult(old)).toBe(false);
  expect(importWorkoutStats(old.exercises)).toEqual({ exercises: 1, sets: 3, minutes: 10 });
  expect(importedWorkoutItem(old.exercises[0]!, "row")).toEqual({ exerciseId: "row", sets: 3, reps: "10–12" });
});
