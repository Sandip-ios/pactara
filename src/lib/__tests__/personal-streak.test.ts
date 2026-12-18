import { describe, expect, it } from "vitest";
import { hasNoCountingCrew, personalKeptDays, personalStreak, soloWeekRow, withCarriedOver } from "../personal-streak";
import { currentStreak } from "../streak-rules";

// 2026-12-07 is a Monday.
describe("personal streak", () => {
  it("first solo check-in starts a 1-day streak", () => {
    expect(personalStreak(["2026-12-08"], "2026-12-08")).toBe(1);
  });
  it("only the day counts, not how many check-ins", () => {
    expect(personalStreak(["2026-12-08", "2026-12-08"], "2026-12-08")).toBe(1);
  });
  it("today still open keeps yesterday's streak", () => {
    expect(personalStreak(["2026-12-07"], "2026-12-08")).toBe(1);
  });
  it("two automatic rest days a week keep the streak", () => {
    // Mon in, Tue rest, Wed rest, Thu in
    expect(personalStreak(["2026-12-07", "2026-12-10"], "2026-12-10")).toBe(4);
  });
  it("a third skipped day in one week breaks it", () => {
    expect(personalStreak(["2026-12-07", "2026-12-11"], "2026-12-11")).toBe(1);
  });
  it("rest allowance resets each Monday", () => {
    // Sat+Sun rest (week 1), Mon+Tue rest (week 2), Wed in
    const kept = personalKeptDays(["2026-12-11", "2026-12-16"], "2026-12-16");
    expect(["2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15"].every((d) => kept.has(d))).toBe(true);
    expect(personalStreak(["2026-12-11", "2026-12-16"], "2026-12-16")).toBe(6);
  });
  it("no check-ins means no streak", () => {
    expect(personalStreak([], "2026-12-08")).toBe(0);
  });
});

describe("carry-over on joining a crew", () => {
  it("the streak number does not reset", () => {
    const solo = ["2026-12-07", "2026-12-08", "2026-12-09"];
    const crew = new Set(["2026-12-10"]);
    expect(currentStreak(new Set([...crew, ...solo]), withCarriedOver(crew, solo, "2026-12-10"), "2026-12-10")).toBe(4);
  });
  it("members with no solo check-ins are unchanged", () => {
    const crew = new Set(["2026-12-09", "2026-12-10"]);
    expect(withCarriedOver(crew, [], "2026-12-10")).toBe(crew);
  });
});

describe("solo celebration week row", () => {
  it.each(["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"])("marks today on %s", (today) => {
    const row = soloWeekRow(today);
    expect(row.map((d) => d.label).join("")).toBe("MTWTFSS");
    expect(row.filter((d) => d.today).map((d) => d.date)).toEqual([today]);
    expect(row[0]?.date).toBe("2026-12-07");
    expect(row[6]?.date).toBe("2026-12-13");
  });
});

describe("solo eligibility uses counting crews", () => {
  const crew = { ended_at: null, start_date: "2026-11-09", duration_days: 30, created_at: "2026-11-09T00:00:00Z" };
  it("allows solo after a pact finishes without ending the crew", () => {
    expect(hasNoCountingCrew([crew], "UTC", new Date("2026-12-09T00:00:00Z"))).toBe(true);
  });
  it("keeps the last pact day counting", () => {
    expect(hasNoCountingCrew([crew], "UTC", new Date("2026-12-08T23:59:00Z"))).toBe(false);
  });
  it("uses the member's local date", () => {
    expect(hasNoCountingCrew([crew], "America/Los_Angeles", new Date("2026-12-09T00:00:00Z"))).toBe(false);
  });
  it("keeps a member with another running crew out of solo mode", () => {
    expect(hasNoCountingCrew([crew, { ...crew, start_date: "2026-12-08" }], "UTC", new Date("2026-12-09T00:00:00Z"))).toBe(false);
  });
  it("uses local creation day and 30 days when bounds are absent", () => {
    expect(hasNoCountingCrew([{ ...crew, start_date: null, duration_days: null }], "UTC", new Date("2026-12-09T00:00:00Z"))).toBe(true);
  });
  it("allows members with only ended crews", () => {
    expect(hasNoCountingCrew([{ ...crew, ended_at: "2026-11-10T00:00:00Z" }], "UTC", new Date("2026-11-11T00:00:00Z"))).toBe(true);
  });
});
