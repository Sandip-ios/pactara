import { describe, expect, it } from "vitest";
import { personalKeptDays, personalStreak, soloWeekRow, withCarriedOver } from "../personal-streak";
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
    expect(currentStreak(withCarriedOver(crew, solo, "2026-12-10"), "2026-12-10")).toBe(4);
  });
  it("members with no solo check-ins are unchanged", () => {
    const crew = new Set(["2026-12-09", "2026-12-10"]);
    expect(withCarriedOver(crew, [], "2026-12-10")).toBe(crew);
  });
});

describe("solo celebration week row", () => {
  it("shows Mon to Fri with today marked", () => {
    const row = soloWeekRow("2026-12-09");
    expect(row.map((d) => d.label).join("")).toBe("MTWTF");
    expect(row.findIndex((d) => d.today)).toBe(2);
  });
});
