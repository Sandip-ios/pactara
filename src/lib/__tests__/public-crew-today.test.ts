import { describe, expect, it } from "vitest";
import { crewTodayParts, publicCelebrationLine, publicMoreCount, publicTodayOthers } from "../public-crew-today";

describe("public crew celebration line", () => {
  it("reads '{n} checked in today' for every n", () => {
    expect(publicCelebrationLine(1)).toBe("1 checked in today");
    expect(publicCelebrationLine(37)).toBe("37 checked in today");
    expect(publicCelebrationLine(1)).not.toContain("teammates");
  });
});

describe("+N more", () => {
  it("is others checked in minus the 3 shown", () => {
    expect(publicMoreCount(0)).toBe(0);
    expect(publicMoreCount(3)).toBe(0);
    expect(publicMoreCount(4)).toBe(1);
    expect(publicMoreCount(250)).toBe(247);
  });
});

describe("public crew today card", () => {
  it("hides nudges, tally, dots and legend for public crews only", () => {
    expect(crewTodayParts(true)).toEqual({ title: "Checked in today", showTally: false, showWeekDots: false, showLegend: false, showNudges: false });
    expect(crewTodayParts(false).showNudges).toBe(true);
    expect(crewTodayParts(false).title).toBe("Crew today");
  });

  it("keeps 3 most recent distinct others, excluding you and blocked", () => {
    const rows = [
      { user_id: "a", activity: "run", created_at: "2026-12-09T08:00:00Z" },
      { user_id: "me", activity: "run", created_at: "2026-12-09T09:00:00Z" },
      { user_id: "b", activity: "gym", created_at: "2026-12-09T10:00:00Z" },
      { user_id: "a", activity: "walk", created_at: "2026-12-09T11:00:00Z" },
      { user_id: "x", activity: "gym", created_at: "2026-12-09T12:00:00Z" },
      { user_id: "c", activity: null, created_at: "2026-12-09T07:00:00Z" },
      { user_id: "d", activity: null, created_at: "2026-12-09T06:00:00Z" },
    ];
    const r = publicTodayOthers(rows, "me", new Set(["x"]));
    expect(r.recent.map((m) => m.userId)).toEqual(["a", "b", "c"]);
    expect(r.recent[0]?.activity).toBe("walk");
    expect(r.total).toBe(4);
    expect(publicMoreCount(r.total)).toBe(1);
  });
});
