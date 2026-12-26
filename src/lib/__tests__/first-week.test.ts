import { describe, expect, it } from "vitest";
import { firstShownDay, mealRealStart, weekRangeLabel } from "@/lib/week-plan";
import { weekHeader, type WeekDayData } from "@/lib/week-view";

// Monday Dec 21 2026 … Sunday Dec 27 2026.
const WEEK = "2026-12-21";
const first = (spans: { from: string; to: string | null }[], finished: string[] = []) => firstShownDay(WEEK, { spans, finished });

describe("the week they started in", () => {
  it("starts on the day they started: Friday Dec 25 shows Dec 25 to Dec 27", () => {
    expect(first([{ from: "2026-12-25", to: null }])).toBe("2026-12-25");
    expect(weekRangeLabel(WEEK, "2026-12-25")).toBe("Dec 25 to Dec 27");
  });
  it("started midweek, on a Monday and on a Sunday", () => {
    expect(first([{ from: "2026-12-23", to: null }])).toBe("2026-12-23");
    expect(first([{ from: "2026-12-21", to: null }])).toBe("2026-12-21");
    expect(first([{ from: "2026-12-27", to: null }])).toBe("2026-12-27");
    expect(weekRangeLabel(WEEK, "2026-12-27")).toBe("Dec 27");
    expect(weekRangeLabel(WEEK, "2026-12-21")).toBe("Dec 21 to Dec 27");
    expect(weekRangeLabel("2026-12-28")).toBe("Dec 28 to Jan 3");
  });
  it("later weeks stay Monday to Sunday", () => {
    expect(firstShownDay("2026-12-28", { spans: [{ from: "2026-12-25", to: null }], finished: [] })).toBe("2026-12-28");
  });
  it("workouts and meals started on different days: the earlier one decides", () => {
    expect(first([{ from: "2026-12-25", to: null }, { from: "2026-12-23", to: null }])).toBe("2026-12-23");
  });
  it("changing days, split or goal later never hides days they already had", () => {
    // A plan from two weeks ago, ended on Thursday for a new one started the same day.
    expect(first([{ from: "2026-12-07", to: "2026-12-24" }, { from: "2026-12-24", to: null }])).toBe(WEEK);
    // The split first set up on Tuesday; its days were changed on Friday.
    expect(first([{ from: "2026-12-22", to: null }])).toBe("2026-12-22");
  });
  it("a plan that ended before this week doesn't bring back the made-up days", () => {
    expect(first([{ from: "2026-03-02", to: "2026-04-10" }, { from: "2026-12-25", to: null }])).toBe("2026-12-25");
  });
  it("a finished workout before the start day always shows, and every day from it on", () => {
    expect(first([{ from: "2026-12-25", to: null }], ["2026-12-22", "2026-12-24"])).toBe("2026-12-22");
    // One from another week changes nothing.
    expect(first([{ from: "2026-12-25", to: null }], ["2026-12-15"])).toBe("2026-12-25");
  });
  it("nothing known keeps the whole week", () => {
    expect(first([])).toBe(WEEK);
  });
});

describe("the day meals really started", () => {
  it("is the day the row was written, inside the Monday week it stores", () => {
    expect(mealRealStart("2026-12-21", "2026-12-25")).toBe("2026-12-25");
    expect(mealRealStart("2026-12-21", "2026-12-21")).toBe("2026-12-21");
  });
  it("keeps the Monday when the day can't be told", () => {
    expect(mealRealStart("2026-12-21", null)).toBe("2026-12-21");
    expect(mealRealStart("2026-12-21", "2027-01-04")).toBe("2026-12-21");
    expect(mealRealStart("2026-12-21", "2026-12-18")).toBe("2026-12-21");
  });
});

describe("the header of a first week", () => {
  const day = (date: string, weekday: number, workout: boolean): WeekDayData => ({
    date, weekday, meals: [], mealRef: null, nextAfter: null,
    slot: workout ? { kind: "workout", status: date === "2026-12-25" ? "today" : "upcoming", item: null, movedTo: null, movedFrom: null } : { kind: "rest" },
  });
  it("Monday to Friday training set up on Friday: Dec 25 to Dec 27, 0 of 1 workout done, one segment", () => {
    const days = [day("2026-12-25", 4, true), day("2026-12-26", 5, false), day("2026-12-27", 6, false)];
    expect(weekHeader({ weekStart: WEEK, today: "2026-12-25", workouts: "split", days })).toEqual({ range: "Dec 25 to Dec 27", count: "0 of 1 workout done", segments: [false] });
  });
});
