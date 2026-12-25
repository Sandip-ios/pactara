import { describe, expect, it } from "vitest";
import { restLeftAfterToday, restUsedInWeek, splitRestCovers } from "../split-rest";

// 2026-12-30 is a Wednesday; the split trains Mon, Tue, Thu, Fri.
const split = { days: [0, 1, 3, 4], startsOn: "2026-12-28" };
const base = { split, today: "2026-12-30", checkedIn: false, covered: false, allowance: 2, restUsedThisWeek: 0 };

describe("split rest day = crew rest day", () => {
  it("covers a split rest day while the crew has a rest day left", () => {
    expect(splitRestCovers(base)).toBe(true);
    expect(splitRestCovers({ ...base, restUsedThisWeek: 1 })).toBe(true);
  });
  it("keeps the check-in and reminders when the allowance is used up", () => {
    expect(splitRestCovers({ ...base, restUsedThisWeek: 2 })).toBe(false);
    expect(splitRestCovers({ ...base, allowance: 0 })).toBe(false);
  });
  it("never covers a training day, a checked-in day or a member without a split", () => {
    expect(splitRestCovers({ ...base, today: "2026-12-31" })).toBe(false);
    expect(splitRestCovers({ ...base, checkedIn: true })).toBe(false);
    expect(splitRestCovers({ ...base, split: null })).toBe(false);
    expect(splitRestCovers({ ...base, today: "2026-12-27" })).toBe(false);
  });
  it("leaves a day that a rest or freeze row already covers alone", () => {
    expect(splitRestCovers({ ...base, covered: true })).toBe(false);
  });
  it("counts rest rows inside the week and what is left after today", () => {
    expect(restUsedInWeek(["2026-12-27", "2026-12-28", "2027-01-03", "2027-01-04"], "2026-12-28", "2027-01-03")).toBe(2);
    expect(restLeftAfterToday(2, 0, true)).toBe(1);
    expect(restLeftAfterToday(2, 1, false)).toBe(1);
    expect(restLeftAfterToday(2, 2, true)).toBe(0);
  });
});
