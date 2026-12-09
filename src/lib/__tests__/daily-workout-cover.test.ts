import { describe, expect, it } from "vitest";
import { DAILY_WORKOUT_COVER_FALLBACK, pickDailyWorkoutCoverColor } from "@/lib/daily-workout-cover";

describe("daily workout cover sampling", () => {
  it("keeps the light-blue fallback for a transparent pixel", () => {
    expect(pickDailyWorkoutCoverColor([[216, 241, 253, 0]])).toBe(DAILY_WORKOUT_COVER_FALLBACK);
  });

  it("uses an opaque light-blue pixel", () => {
    expect(pickDailyWorkoutCoverColor([[216, 241, 253, 255]])).toBe("rgb(216, 241, 253)");
  });

  it("uses the first fully opaque edge pixel", () => {
    expect(pickDailyWorkoutCoverColor([
      [0, 0, 0, 0],
      [216, 241, 253, 249],
      [215, 240, 252, 255],
      [210, 230, 240, 255],
    ])).toBe("rgb(215, 240, 252)");
  });

  it("never samples black, even when its alpha is opaque", () => {
    expect(pickDailyWorkoutCoverColor([[0, 0, 0, 255]])).toBe(DAILY_WORKOUT_COVER_FALLBACK);
  });
});
