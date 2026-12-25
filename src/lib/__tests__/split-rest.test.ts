import { describe, expect, it } from "vitest";
import { restLeftAfterToday, restUsedInWeek, splitRestCovers, withSplitRestToday } from "../split-rest";
import { atRiskGroups, eveningReminderGroups, morningReminderGroups, type RiskGroupInput } from "../streak-risk-plan";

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

describe("reminders on a split rest day", () => {
  // Wednesday 2026-12-30, 9 PM UTC: a rest day in the split.
  const now = new Date("2026-12-30T21:00:00Z");
  const streak = ["2026-12-28", "2026-12-29"];
  const crew = (over: Partial<RiskGroupInput> = {}): RiskGroupInput => ({
    groupId: "g1", name: "FitFam", schedule: { frequency: "daily", days_per_week: 7 }, checkIns: new Set(streak), rests: new Set(), freezes: new Set(), ...over,
  });
  it("skips the morning reminder while a rest day is left", () => {
    expect(morningReminderGroups("UTC", [crew()], now)).toHaveLength(1);
    expect(morningReminderGroups("UTC", withSplitRestToday([crew()], split, "UTC", now), now)).toEqual([]);
  });
  it("keeps every reminder when the crew's rest days are used up", () => {
    // A weekly crew of 6 days has one rest day, already used on Monday... so today still needs a check-in.
    const used = crew({ schedule: { frequency: "weekly", days_per_week: 6 }, checkIns: new Set(["2026-12-27", "2026-12-29"]), rests: new Set(["2026-12-28"]) });
    const after = withSplitRestToday([used], split, "UTC", now);
    expect(after[0]!.rests.has("2026-12-30")).toBe(false);
    expect(morningReminderGroups("UTC", after, now)).toHaveLength(1);
    expect(eveningReminderGroups(17, "UTC", after, now)).toHaveLength(1);
    expect(atRiskGroups("UTC", after, now).map((g) => g.groupId)).toEqual(["g1"]);
  });
  it("leaves training days, checked-in days and members without a split exactly as they were", () => {
    const groups = [crew()];
    expect(withSplitRestToday(groups, null, "UTC", now)).toBe(groups);
    expect(withSplitRestToday(groups, split, "UTC", new Date("2026-12-31T21:00:00Z"))[0]).toBe(groups[0]);
    const done = [crew({ checkIns: new Set([...streak, "2026-12-30"]) })];
    expect(withSplitRestToday(done, split, "UTC", now)[0]).toBe(done[0]);
  });
  it("counts the whole week's rest days even when the job only loaded the last two days", () => {
    // Sunday 2027-01-03: rest rows on Wednesday and Saturday, but a two-day lookback only saw Saturday.
    const sunday = new Date("2027-01-03T08:00:00Z");
    const short = crew({ checkIns: new Set(["2027-01-01"]), rests: new Set(["2027-01-02"]) });
    expect(withSplitRestToday([short], split, "UTC", sunday)[0]!.rests.has("2027-01-03")).toBe(true);
    const whole = withSplitRestToday([short], split, "UTC", sunday, new Map([["g1", ["2026-12-30", "2027-01-02"]]]));
    expect(whole[0]).toBe(short);
    expect(morningReminderGroups("UTC", whole, sunday)).toHaveLength(1);
  });
  it("never changes the crew it was given", () => {
    const g = crew();
    withSplitRestToday([g], split, "UTC", now);
    expect(g.rests.size).toBe(0);
  });
});
