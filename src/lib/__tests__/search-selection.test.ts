import { describe, expect, it } from "vitest";
import { searchExercises, searchLayout, understandQuery, type SearchExercise } from "../exercise-search";
import { addedToast, appendPicks, chipSub, coverageLine, coveredTabs, defaultWorkoutName, pickItem, pickNumber, tabLabelsOf, togglePick } from "../search-selection";

const ex = (id: string, name: string, parts: string[]): SearchExercise => ({ id, name, parts, equipment: "dumbbell", primary: [], difficulty: "beginner", imageStart: "/x.webp" });
const lib = [
  ex("incline", "Incline Curl", ["biceps_long"]),
  ex("preacher", "Preacher Curl", ["biceps_short"]),
  ex("hammer", "Hammer Curl", ["biceps_brachialis", "biceps_brachioradialis"]),
  ex("reverse", "Reverse Curl", ["biceps_brachialis", "biceps_brachioradialis"]),
];
const layout = searchLayout(searchExercises(lib, "biceps"), understandQuery("biceps"));
if (layout.kind !== "tabs") throw new Error("expected tabs");
const tabs = layout.tabs;

describe("picking", () => {
  it("numbers picks in order and renumbers after removing one", () => {
    let p = togglePick([], "incline");
    p = togglePick(p, "preacher");
    p = togglePick(p, "hammer");
    expect(pickNumber(p, "hammer")).toBe(3);
    p = togglePick(p, "incline");
    expect(p).toEqual(["preacher", "hammer"]);
    expect(pickNumber(p, "hammer")).toBe(2);
    expect(pickNumber(p, "incline")).toBeNull();
  });
  it("one pick of a multi-part exercise covers each of its parts", () => {
    expect(coveredTabs(tabs, ["hammer"])).toEqual(["biceps_brachialis", "biceps_brachioradialis"]);
    expect(tabLabelsOf(tabs, "hammer")).toEqual(["Brachialis", "Brachioradialis"]);
    expect(chipSub(tabLabelsOf(tabs, "hammer"), "Dumbbell")).toBe("2 parts");
    expect(chipSub(tabLabelsOf(tabs, "incline"), "Dumbbell")).toBe("Long head");
    expect(chipSub([], "Dumbbell")).toBe("Dumbbell");
  });
});

describe("coverage line", () => {
  it("is amber with the missing parts", () => {
    expect(coverageLine(tabs, ["incline", "preacher"], "parts", "your biceps")).toEqual({ done: false, covered: 2, total: 4, text: "2 of 4 parts · add Brachialis, Brachioradialis" });
  });
  it("is green once every part is hit", () => {
    expect(coverageLine(tabs, ["incline", "preacher", "hammer"], "parts", "your biceps")).toEqual({ done: true, covered: 4, total: 4, text: "Hits all 4 parts of your biceps" });
  });
  it("is absent with no picks", () => {
    expect(coverageLine(tabs, [], "parts", "your biceps")).toBeNull();
  });
});

describe("adding picks", () => {
  const dose = { sets: 3, reps: "10" };
  it("new items take the default dose", () => {
    expect(pickItem("hammer", dose)).toEqual({ exerciseId: "hammer", sets: 3, reps: "10" });
    expect(pickItem("plank", { sets: 3, reps: "", seconds: 30 })).toEqual({ exerciseId: "plank", sets: 3, seconds: 30 });
  });
  it("appends to the end and skips exercises already in the workout", () => {
    const existing = [{ exerciseId: "bench", sets: 4, reps: "8" }, { exerciseId: "hammer", sets: 3, reps: "12" }];
    const r = appendPicks(existing, ["incline", "hammer", "preacher"].map((id) => pickItem(id, dose)));
    expect(r.items.map((i) => i.exerciseId)).toEqual(["bench", "hammer", "incline", "preacher"]);
    expect(r.items[1]).toEqual({ exerciseId: "hammer", sets: 3, reps: "12" });
    expect(r.added).toEqual(["incline", "preacher"]);
    expect(r.skipped).toEqual(["hammer"]);
  });
  it("toast wording", () => {
    expect(addedToast("Arm day", 3, [])).toBe("Added 3 exercises to Arm day");
    expect(addedToast("Arm day", 1, [])).toBe("Added 1 exercise to Arm day");
    expect(addedToast("Arm day", 2, ["Hammer Curl"])).toBe("Added 2 to Arm day. Hammer Curl was already in it.");
    expect(addedToast("Arm day", 1, ["Hammer Curl", "Preacher Curl"])).toBe("Added 1 to Arm day. Hammer Curl and Preacher Curl were already in it.");
    expect(addedToast("Arm day", 0, ["Hammer Curl"])).toBe("Hammer Curl was already in Arm day.");
  });
  it("names a new workout after the muscle", () => {
    expect(defaultWorkoutName("Biceps")).toBe("Biceps workout");
    expect(defaultWorkoutName(null)).toBe("New workout");
  });
});
