import { describe, expect, it } from "vitest";
import { buildFounderUserStats, chicagoDate, inWeek1Cohort, isQuiet, withinDay1 } from "../founder-users-stats";

const now = new Date("2026-12-09T17:00:00Z"); // 11:00 Chicago, Dec 9
const p = (id: string, name: string, created_at: string) => ({ id, name, avatar_url: null, created_at });
const ci = (user_id: string, created_at: string, group_id: string | null = null) => ({ user_id, group_id, created_at });

describe("Chicago day boundaries", () => {
  it("05:59 UTC is still the previous Chicago day, 06:00 UTC is the next (CST)", () => {
    expect(chicagoDate("2026-12-09T05:59:00Z")).toBe("2026-12-08");
    expect(chicagoDate("2026-12-09T06:00:00Z")).toBe("2026-12-09");
  });
  it("counts activeToday by Chicago day, not UTC", () => {
    const s = buildFounderUserStats({ now, crews: [], members: [],
      profiles: [p("a", "Ann Lee", "2026-01-01T00:00:00Z"), p("b", "Bo", "2026-01-01T00:00:00Z")],
      checkIns: [ci("a", "2026-12-09T05:30:00Z"), ci("b", "2026-12-09T06:30:00Z")] });
    expect(s.activeToday).toBe(1);
    expect(s.todayPeople.map((x) => x.firstName)).toEqual(["Bo"]);
    expect(s.activeThisWeek).toBe(2);
    expect(s.daily).toHaveLength(28);
    expect(s.daily[27]).toMatchObject({ date: "2026-12-09", actives: 1 });
  });
});

describe("activation 24h window", () => {
  it("includes exactly 24h, excludes later and before signup", () => {
    expect(withinDay1("2026-12-01T10:00:00Z", "2026-12-02T10:00:00Z")).toBe(true);
    expect(withinDay1("2026-12-01T10:00:00Z", "2026-12-02T10:00:01Z")).toBe(false);
    expect(withinDay1("2026-12-01T10:00:00Z", "2026-12-01T09:00:00Z")).toBe(false);
  });
});

describe("quiet window", () => {
  it("is 3 to 27 days since the last check-in", () => {
    expect([2, 3, 27, 28].map(isQuiet)).toEqual([false, true, true, false]);
  });
  it("lists most recent first, first names only", () => {
    const s = buildFounderUserStats({ now, crews: [], members: [],
      profiles: [p("a", "Ann Lee", "2026-01-01T00:00:00Z"), p("b", "Bo Diaz", "2026-01-01T00:00:00Z"), p("c", "Cy", "2026-01-01T00:00:00Z")],
      checkIns: [ci("a", "2026-12-01T18:00:00Z"), ci("b", "2026-12-05T18:00:00Z"), ci("c", "2026-12-08T18:00:00Z")] });
    expect(s.quiet.map((q) => q.firstName)).toEqual(["Bo", "Ann"]);
  });
});

describe("week-1 cohort", () => {
  it("is signups 8 to 14 Chicago days ago, retained if active in last 7 days", () => {
    expect([7, 8, 14, 15].map(inWeek1Cohort)).toEqual([false, true, true, false]);
    const s = buildFounderUserStats({ now, crews: [], members: [],
      profiles: [p("a", "A", "2026-12-01T18:00:00Z"), p("b", "B", "2026-11-25T18:00:00Z"), p("c", "C", "2026-12-02T18:00:00Z")],
      checkIns: [ci("a", "2026-12-08T18:00:00Z")] });
    expect(s.week1Retention).toEqual({ cohort: 2, retained: 1 });
  });
});
