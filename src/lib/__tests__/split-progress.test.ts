import { describe, expect, it } from "vitest";
import { advanceSplit, isSplitRestDay, nextSplitWorkout, partForDate, splitAhead, splitWeek, splitWeekFrom, type SavedSplit } from "../training-split";

const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
// 2026-12-28 is a Monday. Upper Lower on Mon, Tue, Thu, Fri.
const START = "2026-12-28";
const base: SavedSplit = { split: "ul", days: [0, 1, 3, 4], startsOn: START, position: 0, lastDoneOn: null };
const part = (s: SavedSplit, d: string) => { const p = partForDate(s, d); return !p ? null : p.rest ? "Rest" : p.part; };

describe("split progress", () => {
  it("trains the pattern at the current position on a training day and rests on the others", () => {
    expect(part(base, START)).toBe("Upper");
    expect(part(base, addDay(START, 2))).toBe("Rest");
    expect(part({ ...base, position: 1 }, addDay(START, 1))).toBe("Lower");
    expect(partForDate(base, addDay(START, -1))).toBeNull();
  });

  it("moves on once per local day, and only on a training day", () => {
    expect(advanceSplit(base, START)).toEqual({ position: 1, lastDoneOn: START });
    expect(advanceSplit({ ...base, position: 1, lastDoneOn: START }, START)).toBeNull();
    expect(advanceSplit(base, addDay(START, 2))).toBeNull();
    expect(advanceSplit(base, addDay(START, -3))).toBeNull();
    expect(advanceSplit({ ...base, position: 3 }, addDay(START, 4))).toEqual({ position: 0, lastDoneOn: addDay(START, 4) });
  });

  it("keeps today's finished workout as today's and lines the next one up", () => {
    const done = { ...base, position: 1, lastDoneOn: START };
    expect(part(done, START)).toBe("Upper");
    expect(nextSplitWorkout(done, START)).toMatchObject({ offset: 1, weekday: 1, day: { part: "Lower" } });
    expect(part(done, addDay(START, 1))).toBe("Lower");
  });

  it("a swapped day moves the split only when it is the same part", () => {
    expect(advanceSplit(base, START, "Lower")).toBeNull();
    expect(advanceSplit(base, START, "Upper")).toEqual({ position: 1, lastDoneOn: START });
  });

  it("carries a missed workout to the next training day over several weeks", () => {
    let s = base;
    const trained: string[] = [];
    // Four weeks; they skip every Tuesday and the whole third week.
    for (let i = 0; i < 28; i++) {
      const date = addDay(START, i);
      const today = partForDate(s, date)!;
      if (today.rest) continue;
      const skip = i % 7 === 1 || (i >= 14 && i < 21);
      if (skip) continue;
      trained.push(today.part);
      const next = advanceSplit(s, date)!;
      s = { ...s, position: next.position, lastDoneOn: next.lastDoneOn };
    }
    // Nothing is lost or repeated: the pattern simply continues.
    expect(trained).toEqual(["Upper", "Lower", "Upper", "Lower", "Upper", "Lower", "Upper", "Lower", "Upper"]);
    expect(s.position).toBe(1);
  });

  it("abs and calves stay with the pattern position, not the weekday", () => {
    const slots = splitWeek("ul", base.days)!;
    for (let p = 0; p < 4; p++) {
      const today = partForDate({ ...base, position: p }, addDay(START, 3));
      expect(today).toMatchObject({ rest: false, part: slots[p]!.part, abs: slots[p]!.abs, calves: slots[p]!.calves });
    }
  });

  it("labels the week ahead from the position", () => {
    const behind = { ...base, position: 1 };
    const ahead = splitAhead(behind, addDay(START, 2), 7)!; // Wednesday, one workout behind
    expect(ahead.map((d) => (d.day.rest ? "Rest" : d.day.part))).toEqual(["Rest", "Lower", "Upper", "Rest", "Rest", "Lower", "Upper"]);
    const week = splitWeekFrom(behind, addDay(START, 2))!;
    expect(week.map((d) => (d.rest ? "Rest" : d.part))).toEqual(["Lower", "Upper", "Rest", "Lower", "Upper", "Rest", "Rest"]);
    expect(nextSplitWorkout(behind, addDay(START, 2))).toMatchObject({ offset: 1, day: { part: "Lower" } });
  });

  it("a week with nothing missed is the week the setup showed", () => {
    const preview: SavedSplit = { split: "ul", days: [0, 1, 3, 4], startsOn: START };
    expect(splitWeekFrom(base, START)).toEqual(splitWeekFrom(preview, START));
  });

  it("a 7-day split reaches its Mobility day by position", () => {
    const seven: SavedSplit = { split: "ppl", days: [0, 1, 2, 3, 4, 5, 6], startsOn: START, position: 6, lastDoneOn: null };
    expect(part(seven, addDay(START, 9))).toBe("Mobility");
    expect(isSplitRestDay(seven, addDay(START, 9))).toBe(false);
  });

  it("knows a split rest day", () => {
    expect(isSplitRestDay(base, addDay(START, 2))).toBe(true);
    expect(isSplitRestDay(base, START)).toBe(false);
    expect(isSplitRestDay(base, addDay(START, -5))).toBe(false);
    expect(isSplitRestDay(null, START)).toBe(false);
  });
});
