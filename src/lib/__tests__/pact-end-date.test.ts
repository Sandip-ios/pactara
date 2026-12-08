import { describe, expect, it } from "vitest";
import { pactLastDay } from "../pact-cycle";
import { durationForEndDate, endDateBounds, endDateForDays, formatEndDate, isIsoDay, isPickableEndDate, monthWeeks, pactDaysThrough } from "../pact-end-date";
import { localDateFor } from "../daily-posts.functions";

describe("pick an end date", () => {
  it("Dec 8 2026 through Feb 8 2027 is a 63-day pact ending on the picked date", () => {
    expect(pactDaysThrough("2026-12-08", "2027-02-08")).toBe(63);
    expect(durationForEndDate("2026-12-08", "2027-02-08")).toBe(63);
    expect(pactLastDay("2026-12-08", 63)).toBe("2027-02-08");
    expect(formatEndDate("2027-02-08")).toBe("Mon, Feb 8, 2027");
  });
  it("only tomorrow through today + 364 can be picked", () => {
    expect(endDateBounds("2026-12-08")).toEqual({ min: "2026-12-09", max: "2027-12-07" });
    expect(isPickableEndDate("2026-12-08", "2026-12-08")).toBe(false);
    expect(isPickableEndDate("2026-12-08", "2027-12-07")).toBe(true);
    expect(isPickableEndDate("2026-12-08", "2027-12-08")).toBe(false);
    expect(pactDaysThrough("2026-12-08", "2027-12-07")).toBe(365);
  });
  it("server rejects an end date before the start and clamps to 365", () => {
    expect(durationForEndDate("2026-12-08", "2026-12-07")).toBeNull();
    expect(durationForEndDate("2026-12-08", "2026-12-08")).toBe(1);
    expect(durationForEndDate("2026-12-08", "2028-06-01")).toBe(365);
    expect(isIsoDay("2027-02-30")).toBe(false);
    expect(isIsoDay("2027-02-08")).toBe(true);
  });
  it("a saved custom length resumes as its end date", () => {
    expect(endDateForDays("2026-12-08", 63)).toBe("2027-02-08");
  });
  it("February 2027 calendar starts on Sun Jan 31 and ends Sat Mar 6", () => {
    const w = monthWeeks(2027, 1);
    expect(w).toHaveLength(5);
    expect(w[0]?.[0]).toEqual({ iso: "2027-01-31", day: 31, inMonth: false });
    expect(w[4]?.[6]).toEqual({ iso: "2027-03-06", day: 6, inMonth: false });
  });
  it("crew start date is the creator's local day, not the UTC day", () => {
    const evening = new Date("2026-12-09T03:30:00Z"); // 9:30 PM Dec 8 in Chicago
    expect(localDateFor("America/Chicago", evening)).toBe("2026-12-08");
    expect(localDateFor("UTC", evening)).toBe("2026-12-09");
  });
});
