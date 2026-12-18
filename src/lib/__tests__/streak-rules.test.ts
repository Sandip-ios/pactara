import { describe, expect, it } from "vitest";
import {
  bestStreak,
  bestStreakRun,
  closeDay,
  currentStreak,
  groupStreak,
  localWeek,
  restAllowance,
  weekStartIso,
  weeklyTarget,
} from "../streak-rules";

describe("weeks run Monday to Sunday in the member's timezone", () => {
  // Monday Nov 16 2026, 03:00 UTC = Sunday Nov 15 evening in the US.
  const mondayEarlyUtc = new Date("2026-11-16T03:00:00Z");

  it("America/Chicago is still in the week of Nov 9 (Sunday night)", () => {
    expect(localWeek("America/Chicago", mondayEarlyUtc)).toEqual({
      today: "2026-11-15",
      weekStart: "2026-11-09",
      weekEnd: "2026-11-15",
    });
  });

  it("America/New_York is still Sunday Nov 15 too", () => {
    expect(localWeek("America/New_York", mondayEarlyUtc).weekStart).toBe("2026-11-09");
  });

  it("UTC has already started the week of Nov 16", () => {
    expect(localWeek("UTC", mondayEarlyUtc)).toEqual({
      today: "2026-11-16",
      weekStart: "2026-11-16",
      weekEnd: "2026-11-22",
    });
  });

  it("New York rolls into the new week at its own midnight", () => {
    expect(localWeek("America/New_York", new Date("2026-11-16T05:00:00Z")).weekStart).toBe("2026-11-16");
    expect(localWeek("America/Chicago", new Date("2026-11-16T05:00:00Z")).weekStart).toBe("2026-11-09");
  });

  it("Sunday belongs to the week that started the Monday before", () => {
    expect(weekStartIso("2026-11-22")).toBe("2026-11-16");
    expect(weekStartIso("2026-11-23")).toBe("2026-11-23");
  });
});

describe("rest days allowed per week", () => {
  it("is 7 minus the days per week", () => {
    expect(restAllowance({ frequency: "specific", days_per_week: 5 })).toBe(2);
    expect(restAllowance({ frequency: "specific", days_per_week: 3 })).toBe(4);
    expect(restAllowance({ frequency: "specific", days_per_week: 6 })).toBe(1);
  });

  it("stays at 2 for 7-days-a-week and daily groups", () => {
    expect(restAllowance({ frequency: "specific", days_per_week: 7 })).toBe(2);
    expect(restAllowance({ frequency: "daily", days_per_week: 7 })).toBe(2);
    expect(restAllowance({ frequency: "daily", days_per_week: 3 })).toBe(2);
  });

  it("weekly target follows days per week", () => {
    expect(weeklyTarget({ frequency: "specific", days_per_week: 5 })).toBe(5);
    expect(weeklyTarget({ frequency: "specific", days_per_week: 3 })).toBe(3);
  });

  it("daily groups show a weekly target of 5 (7 minus their 2 rest days)", () => {
    expect(weeklyTarget({ frequency: "daily", days_per_week: 7 })).toBe(5);
    expect(weeklyTarget({ frequency: "specific", days_per_week: 7 })).toBe(5);
    // Groups set to daily that store 3 or 4 days a week are still daily.
    expect(weeklyTarget({ frequency: "daily", days_per_week: 3 })).toBe(5);
    expect(weeklyTarget({ frequency: "daily", days_per_week: 4 })).toBe(5);
    expect(restAllowance({ frequency: "daily", days_per_week: 4 })).toBe(2);
  });
});

describe("a day that closes without a check-in", () => {
  const fiveDayGroup = restAllowance({ frequency: "specific", days_per_week: 5 });

  it("uses a rest day automatically while any are left, then is missed", () => {
    let used = 0;
    const outcomes = [] as string[];
    for (let day = 0; day < 3; day++) {
      const o = closeDay({ checkedIn: false, protectedDay: false, restUsedThisWeek: used, allowance: fiveDayGroup });
      if (o === "rest") used += 1;
      outcomes.push(o);
    }
    expect(outcomes).toEqual(["rest", "rest", "missed"]);
  });

  it("is kept when they checked in or a freeze covers it", () => {
    expect(closeDay({ checkedIn: true, protectedDay: false, restUsedThisWeek: 9, allowance: 2 })).toBe("kept");
    expect(closeDay({ checkedIn: false, protectedDay: true, restUsedThisWeek: 9, allowance: 2 })).toBe("kept");
  });
});

describe("current streak uses the member's local date", () => {
  it("does not drop to 0 on a US evening when UTC is already tomorrow", () => {
    // Fri Nov 20, 8 PM in Chicago = Sat Nov 21 02:00 UTC. Checked in Tue–Thu, not yet today.
    const kept = new Set(["2026-11-17", "2026-11-18", "2026-11-19"]);
    const evening = new Date("2026-11-21T02:00:00Z");
    expect(currentStreak(kept, [], localWeek("America/Chicago", evening).today)).toBe(3);
    // The old UTC-date logic looked at Nov 21 / Nov 20 and found nothing.
    expect(currentStreak(kept, [], evening.toISOString().slice(0, 10))).toBe(0);
  });

  it("counts rest days and freezes as kept", () => {
    // check-in, rest, freeze
    expect(currentStreak(new Set(["2026-11-18"]), ["2026-11-19", "2026-11-20"], "2026-11-20")).toBe(3);
  });
});

describe("rest days and freezes never start a streak", () => {
  it("a rest day only is 0", () => {
    // Joined at 12:51 am, never checked in, the nightly job wrote a rest day.
    expect(currentStreak(new Set(), ["2026-12-16"], "2026-12-17")).toBe(0);
    expect(currentStreak(new Set(), ["2026-12-17"], "2026-12-17")).toBe(0);
    expect(bestStreak([], ["2026-12-16"])).toBe(0);
  });

  it("a check-in then a rest day is 2", () => {
    expect(currentStreak(new Set(["2026-12-16"]), ["2026-12-17"], "2026-12-17")).toBe(2);
    expect(bestStreak(["2026-12-16"], ["2026-12-17"])).toBe(2);
  });

  it("a rest day then a check-in today is 1", () => {
    expect(currentStreak(new Set(["2026-12-17"]), ["2026-12-16"], "2026-12-17")).toBe(1);
    expect(bestStreak(["2026-12-17"], ["2026-12-16"])).toBe(1);
    expect(bestStreakRun(["2026-12-17"], ["2026-12-16"])).toEqual({ count: 1, start: "2026-12-17", end: "2026-12-17" });
  });

  it("rest, rest, check-in, rest today is 2", () => {
    const covered = ["2026-12-14", "2026-12-15", "2026-12-17"];
    expect(currentStreak(new Set(["2026-12-16"]), covered, "2026-12-17")).toBe(2);
    expect(bestStreak(["2026-12-16"], covered)).toBe(2);
    expect(bestStreakRun(["2026-12-16"], covered)).toEqual({ count: 2, start: "2026-12-16", end: "2026-12-17" });
  });

  it("check-in, rest, check-in is still 3", () => {
    const checkIns = ["2026-12-15", "2026-12-17"];
    expect(currentStreak(new Set(checkIns), ["2026-12-16"], "2026-12-17")).toBe(3);
    expect(bestStreak(checkIns, ["2026-12-16"])).toBe(3);
    expect(bestStreakRun(checkIns, ["2026-12-16"])).toEqual({ count: 3, start: "2026-12-15", end: "2026-12-17" });
  });

  it("freezes only across several days is 0", () => {
    const freezes = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"];
    expect(currentStreak(new Set(), freezes, "2026-12-17")).toBe(0);
    expect(bestStreak([], freezes)).toBe(0);
  });

  it("an older check-in does not rescue a later run of rest days", () => {
    // Check-in Dec 10, gap, then rest days only.
    expect(currentStreak(new Set(["2026-12-10"]), ["2026-12-16", "2026-12-17"], "2026-12-17")).toBe(0);
    expect(bestStreakRun(["2026-12-10"], ["2026-12-14", "2026-12-15", "2026-12-16"])).toEqual({ count: 1, start: "2026-12-10", end: "2026-12-10" });
  });

  it("a crew where everyone only rested has no crew streak", () => {
    const rested = { joinedOn: "2026-12-15", kept: new Set(["2026-12-16", "2026-12-17"]), checkIns: new Set<string>() };
    expect(groupStreak([rested, { ...rested }], "2026-12-17")).toBe(0);
    const active = { joinedOn: "2026-12-15", kept: new Set(["2026-12-16", "2026-12-17"]), checkIns: new Set(["2026-12-16"]) };
    expect(groupStreak([rested, active], "2026-12-17")).toBe(2);
  });

  it("a crew drops rest-only days before anyone checked in", () => {
    const rested = { joinedOn: "2026-12-14", kept: new Set(["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17"]), checkIns: new Set<string>() };
    expect(groupStreak([rested, { ...rested, checkIns: new Set(["2026-12-17"]) }], "2026-12-17")).toBe(1);
    expect(groupStreak([rested, { ...rested, checkIns: new Set(["2026-12-16"]) }], "2026-12-17")).toBe(2);
    expect(groupStreak([rested, { ...rested, checkIns: new Set(["2026-12-15", "2026-12-17"]) }], "2026-12-17")).toBe(3);
  });
});

describe("group streak with mixed rest days", () => {
  it("counts days where every joined member checked in or rested", () => {
    const ana = { joinedOn: "2026-11-01", kept: new Set(["2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"]) , checkIns: new Set(["2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"]) };
    // Ben rested on the 18th (still kept), checked in on the others.
    const ben = { joinedOn: "2026-11-01", kept: new Set(["2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"]) , checkIns: new Set(["2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"]) };
    expect(groupStreak([ana, ben], "2026-11-20")).toBe(4);
  });

  it("breaks on a day one member neither checked in nor rested", () => {
    const ana = { joinedOn: "2026-11-01", kept: new Set(["2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"]) , checkIns: new Set(["2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20"]) };
    const ben = { joinedOn: "2026-11-01", kept: new Set(["2026-11-17", "2026-11-19", "2026-11-20"]) , checkIns: new Set(["2026-11-17", "2026-11-19", "2026-11-20"]) };
    expect(groupStreak([ana, ben], "2026-11-20")).toBe(2);
  });

  it("ignores members on days before they joined", () => {
    const ana = { joinedOn: "2026-11-01", kept: new Set(["2026-11-18", "2026-11-19", "2026-11-20"]) , checkIns: new Set(["2026-11-18", "2026-11-19", "2026-11-20"]) };
    const newcomer = { joinedOn: "2026-11-20", kept: new Set(["2026-11-20"]) , checkIns: new Set(["2026-11-20"]) };
    expect(groupStreak([ana, newcomer], "2026-11-20")).toBe(3);
  });
});
