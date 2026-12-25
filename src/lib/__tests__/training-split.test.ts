import { describe, expect, it } from "vitest";
import {
  PART_MUSCLES, SPLITS, SPLIT_KEYS, aimLine, calfSetsFor, frequencyLabel, isSplitOffered, offeredSplits, partForDate,
  recommendedSplit, splitCounts, splitPattern, splitWeek, splitWeekView, trainingOrder, trainsLegs, type SplitKey,
} from "../training-split";

const offered = (n: number) => SPLIT_KEYS.filter((k) => isSplitOffered(k, n));

describe("splits per number of days", () => {
  it("offers exactly the approved splits for each day count", () => {
    expect(offered(1)).toEqual(["full"]);
    expect(offered(2)).toEqual(["full", "ul", "gl"]);
    expect(offered(3)).toEqual(["full", "ulf", "ppl", "pair", "gl"]);
    expect(offered(4)).toEqual(["full", "ul", "pair", "one", "gl"]);
    expect(offered(5)).toEqual(["ul", "mix", "pair", "one", "gl"]);
    expect(offered(6)).toEqual(["ul", "ppl", "pair", "one", "gl"]);
    expect(offered(7)).toEqual(offered(6));
    expect(offered(0)).toEqual([]);
  });
  it("repeats the list to fill the days and adds Mobility as the 7th day", () => {
    expect(splitPattern("full", 3)).toEqual(["Full Body", "Full Body", "Full Body"]);
    expect(splitPattern("ul", 5)).toEqual(["Upper", "Lower", "Upper", "Lower", "Upper"]);
    expect(splitPattern("ppl", 6)).toEqual(["Push", "Pull", "Legs", "Push", "Pull", "Legs"]);
    expect(splitPattern("ppl", 7)).toEqual(["Push", "Pull", "Legs", "Push", "Pull", "Legs", "Mobility"]);
    expect(splitPattern("pair", 6)).toEqual(["Chest & Back", "Shoulders & Arms", "Legs", "Chest & Back", "Shoulders & Arms", "Legs"]);
    expect(splitPattern("gl", 6)).toEqual(["Glutes", "Upper", "Lower", "Glutes", "Upper", "Lower"]);
    expect(splitPattern("one", 4)).toEqual(["Chest & Triceps", "Back & Biceps", "Legs", "Shoulders"]);
    expect(splitPattern("mix", 5)).toEqual(["Push", "Pull", "Legs", "Upper", "Lower"]);
    expect(splitPattern("full", 5)).toBeNull();
    expect(splitPattern("ppl", 4)).toBeNull();
    expect(splitPattern("mix", 7)).toBeNull();
  });
  it("labels read as approved", () => {
    expect(SPLITS.map((s) => s.label)).toEqual(["Full Body", "Upper Lower", "Upper Lower Full", "Push Pull Legs", "Push Pull Legs + Upper Lower", "Muscle Pairs", "Body Part Split", "Glute Focus"]);
  });
});

describe("muscle counts and frequency label", () => {
  it("counts workouts per muscle", () => {
    expect(splitCounts("ppl", 6)).toEqual({ counts: { c: 2, b: 2, s: 2, t: 2, p: 2, q: 2, h: 2 }, low: 2 });
    expect(splitCounts("gl", 3)).toEqual({ counts: { c: 2, b: 2, s: 2, t: 2, p: 2, q: 1, h: 2 }, low: 1 });
    expect(splitCounts("full", 5)).toBeNull();
    expect(PART_MUSCLES.Mobility).toBe("");
  });
  it("words the frequency", () => {
    expect(frequencyLabel("full", 1)).toBe("Every muscle once a week");
    expect(frequencyLabel("full", 2)).toBe("Every muscle twice a week");
    expect(frequencyLabel("full", 3)).toBe("Every muscle 3 times a week");
    expect(frequencyLabel("full", 4)).toBe("Every muscle 4 times a week");
    expect(frequencyLabel("ul", 2)).toBe("Most muscles once a week");
    expect(frequencyLabel("ul", 4)).toBe("Every muscle twice a week");
    expect(frequencyLabel("ul", 5)).toBe("Every muscle twice a week");
    expect(frequencyLabel("ul", 6)).toBe("Every muscle 3 times a week");
    expect(frequencyLabel("ulf", 3)).toBe("Every muscle twice a week");
    expect(frequencyLabel("ppl", 3)).toBe("Most muscles once a week");
    expect(frequencyLabel("ppl", 7)).toBe("Every muscle twice a week");
    expect(frequencyLabel("mix", 5)).toBe("Every muscle twice a week");
    expect(frequencyLabel("pair", 3)).toBe("Most muscles once a week");
    expect(frequencyLabel("pair", 5)).toBe("Chest and back twice, the rest once");
    expect(frequencyLabel("pair", 6)).toBe("Every muscle twice a week");
    expect(frequencyLabel("one", 5)).toBe("Most muscles once a week");
    expect(frequencyLabel("gl", 2)).toBe("Glutes twice, the rest once");
    expect(frequencyLabel("gl", 3)).toBe("Glutes and upper body twice, quads once");
    expect(frequencyLabel("gl", 4)).toBe("Every muscle twice a week");
    expect(frequencyLabel("gl", 5)).toBe("Every muscle twice a week");
    expect(frequencyLabel("gl", 6)).toBe("Every muscle twice a week");
  });
});

describe("recommended split and offer order", () => {
  it("recommends by days, goal and experience", () => {
    expect(recommendedSplit(1, "glutes", "regular")).toBe("full");
    expect(recommendedSplit(4, "glutes", "new")).toBe("gl");
    expect(recommendedSplit(2, "muscle", "regular")).toBe("full");
    expect(recommendedSplit(3, "strength", "some")).toBe("full");
    expect(recommendedSplit(4, "muscle", "new")).toBe("full");
    expect(recommendedSplit(5, "fat_loss", "new")).toBe("ul");
    expect(recommendedSplit(7, "muscle", "new")).toBe("ul");
    expect(recommendedSplit(4, "muscle", "some")).toBe("ul");
    expect(recommendedSplit(5, "muscle", "regular")).toBe("mix");
    expect(recommendedSplit(6, "strength", "regular")).toBe("ppl");
    expect(recommendedSplit(7, "muscle", "some")).toBe("ppl");
  });
  it("always recommends a split that is offered", () => {
    for (let n = 1; n <= 7; n++) for (const g of ["muscle", "fat_loss", "glutes", "strength"] as const) for (const e of ["new", "some", "regular"] as const) {
      expect(isSplitOffered(recommendedSplit(n, g, e), n)).toBe(true);
    }
  });
  it("orders recommended first, then every-muscle-twice splits, then the rest", () => {
    expect(offeredSplits(3, "muscle", "regular").map((o) => o.key)).toEqual(["full", "ulf", "ppl", "pair", "gl"]);
    expect(offeredSplits(3, "glutes", "regular").map((o) => o.key)).toEqual(["gl", "full", "ulf", "ppl", "pair"]);
    expect(offeredSplits(5, "muscle", "regular").map((o) => o.key)).toEqual(["mix", "ul", "gl", "pair", "one"]);
    expect(offeredSplits(4, "muscle", "regular").map((o) => o.key)).toEqual(["ul", "full", "gl", "pair", "one"]);
    expect(offeredSplits(4, "muscle", "regular")[0]).toMatchObject({ recommended: true, label: "Upper Lower", frequency: "Every muscle twice a week" });
    expect(offeredSplits(4, "muscle", "regular").filter((o) => o.recommended)).toHaveLength(1);
  });
});

describe("training order and extras", () => {
  it("sorts the days from the start weekday, today first", () => {
    expect(trainingOrder([0, 2, 4], 2)).toEqual([2, 4, 0]);
    expect(trainingOrder([0, 2, 4], 3)).toEqual([4, 0, 2]);
    expect(trainingOrder([6, 1, 1, 3], 0)).toEqual([1, 3, 6]);
  });
  it("puts abs on the two workouts furthest apart and calves on leg days first", () => {
    const week = splitWeek("ppl", [0, 1, 2, 3, 4, 5])!;
    expect(week.map((d) => d.part)).toEqual(["Push", "Pull", "Legs", "Push", "Pull", "Legs"]);
    expect(week.filter((d) => d.abs).map((d) => d.weekday)).toEqual([0, 3]);
    expect(week.filter((d) => !d.calves).map((d) => d.weekday)).toEqual([4]);
    expect(week.filter((d) => d.calves).every((d) => d.calfSets === 3)).toBe(true);
    const one = splitWeek("full", [4])!;
    expect(one).toEqual([{ weekday: 4, part: "Full Body", abs: true, calves: true, calfSets: 4 }]);
    // Sunday and Monday are neighbours: Mon/Thu is the widest pair of Mon, Thu, Sun.
    expect(splitWeek("full", [0, 3, 6])!.filter((d) => d.abs).map((d) => d.weekday)).toEqual([0, 3]);
  });
  it("words the aim line and calf sets", () => {
    expect(aimLine(1)).toBe("A good start, with abs and calves included.");
    expect(aimLine(2)).toBe("Aim to train every muscle twice a week. Abs and calves are in both workouts.");
    expect(aimLine(3)).toBe("Aim to train every muscle twice a week. Calves get 3 days, abs get 2.");
    expect(aimLine(7)).toBe("Aim to train every muscle twice a week. Calves get 5 days, abs get 2.");
    expect([1, 2, 3, 4, 5].map(calfSetsFor)).toEqual([4, 4, 4, 3, 3]);
  });

  it("holds for all 127 day combinations with every offered split", () => {
    let checked = 0;
    for (let mask = 1; mask < 128; mask++) {
      const days = [0, 1, 2, 3, 4, 5, 6].filter((d) => mask & (1 << d));
      const n = days.length;
      for (const start of days) {
        const order = trainingOrder(days, start);
        expect(order[0]).toBe(start);
        for (const key of offered(n)) {
          const week = splitWeek(key as SplitKey, order)!;
          const work = week.filter((d) => d.part !== "Mobility");
          const legs = work.filter((d) => trainsLegs(d.part));
          expect(week).toHaveLength(n);
          expect(splitPattern(key, n)).toHaveLength(n);
          expect(week.filter((d) => d.part === "Mobility")).toHaveLength(n === 7 ? 1 : 0);
          expect(week.filter((d) => d.abs)).toHaveLength(Math.min(work.length, 2));
          expect(week.filter((d) => d.calves)).toHaveLength(Math.min(n, 5));
          expect(legs.length).toBeLessThanOrEqual(5);
          expect(legs.every((d) => d.calves)).toBe(true);
          expect(week.filter((d) => d.part === "Mobility").every((d) => !d.abs && !d.calves)).toBe(true);
          expect(week.filter((d) => d.calves).every((d) => d.calfSets === calfSetsFor(Math.min(n, 5)))).toBe(true);
          const view = splitWeekView({ split: key, days: order })!;
          expect(view.filter((d) => !d.rest)).toHaveLength(n);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1500);
  });
});

describe("partForDate", () => {
  // 2026-12-23 is a Wednesday (2).
  const saved = { split: "ul" as const, days: [2, 4, 5, 0], startsOn: "2026-12-23" };
  it("gives the part with its extras on a training day", () => {
    expect(partForDate(saved, "2026-12-23")).toEqual({ rest: false, part: "Upper", abs: true, calves: true, calfSets: 3 });
    expect(partForDate(saved, "2026-12-25")).toMatchObject({ rest: false, part: "Lower", calves: true });
    expect(partForDate(saved, "2026-12-28")).toMatchObject({ rest: false, part: "Lower" });
    expect(partForDate(saved, "2026-12-30")).toMatchObject({ rest: false, part: "Upper" });
  });
  it("is rest on the other days", () => {
    expect(partForDate(saved, "2026-12-24")).toEqual({ rest: true });
    expect(partForDate(saved, "2026-12-27")).toEqual({ rest: true });
  });
  it("is null without a split, before the start date, or when the row doesn't fit", () => {
    expect(partForDate(null, "2026-12-23")).toBeNull();
    expect(partForDate(saved, "2026-12-22")).toBeNull();
    expect(partForDate({ split: "ppl", days: [0, 1], startsOn: "2026-12-01" }, "2026-12-23")).toBeNull();
  });
});
