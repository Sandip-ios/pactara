import { describe, expect, it } from "vitest";
import { followProfileStats } from "../follow-profile";
import { progressStreak } from "../progress-view";
import { feedDayNumber } from "../feed-view";

describe("a member who never checked in has no streak", () => {
  // Joined a crew at 12:51 am, never checked in; the nightly job wrote a rest day.
  const now = new Date("2026-12-17T15:00:00Z");
  const crew = { id: "g1", dates: [] as string[], freezes: ["2026-12-16"] };

  it("member profile shows 0, not a 1-day streak", () => {
    expect(followProfileStats({ timezone: "UTC", crews: [crew], badge_count: 0 }, now).current_streak).toBe(0);
  });

  it("a first real check-in does not count an earlier rest day", () => {
    const active = { ...crew, dates: ["2026-12-17"] };
    expect(followProfileStats({ timezone: "UTC", crews: [active], badge_count: 0 }, now).current_streak).toBe(1);
  });

  it("counts rest after the first check-in but not before it", () => {
    const active = { ...crew, dates: ["2026-12-16"], freezes: ["2026-12-14", "2026-12-15", "2026-12-17"] };
    expect(followProfileStats({ timezone: "UTC", crews: [active], badge_count: 0 }, now).current_streak).toBe(2);
  });

  it("Your progress and the feed's Day n follow the same rule", () => {
    expect(progressStreak([{ dates: [], covered: ["2026-12-16", "2026-12-17"] }], "2026-12-17")).toBe(0);
    expect(feedDayNumber([], ["2026-12-16"], "2026-12-17")).toBe(0);
    expect(feedDayNumber(["2026-12-15"], ["2026-12-16"], "2026-12-17")).toBe(2);
  });
});
