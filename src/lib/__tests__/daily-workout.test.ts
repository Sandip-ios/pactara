import { describe, expect, it } from "vitest";
import {
  DAILY_CHIPS,
  WEEKDAY_ROTATION,
  buildDailyWorkout,
  dailyWorkoutPushCopy,
  dailyWorkoutSeed,
  equipmentText,
  parseFocus,
  pickDailyFocus,
  shouldSendDailyWorkoutPush,
  weekdayIndex,
} from "@/lib/daily-workout";
import { FOCUSES, focusTitle, partsForFocus, type FocusKey, type MatchExercise, type MatchSetup } from "@/lib/workout-match";

const setup: MatchSetup = { equipment: ["dumbbells"], level: "intermediate", goal: "muscle", minutes: 45 };
const seed = dailyWorkoutSeed("user-1", "2026-12-07");

describe("daily focus chips", () => {
  it("matches all 12 picker options in exactly the same order", () => {
    expect(DAILY_CHIPS).toEqual(FOCUSES.map((focus) => focus.key));
    expect(DAILY_CHIPS.map((key) => focusTitle([key]))).toEqual([
      "Push", "Pull", "Legs", "Full body", "Chest", "Back", "Shoulders", "Arms", "Biceps", "Triceps", "Glutes", "Core",
    ]);
  });

  it.each<[FocusKey, string]>([["back_bis", "Back & Bis"], ["chest_tris", "Chest & Tris"]])(
    "keeps saved %s workouts without selecting a replacement chip",
    (key, title) => {
      const override = parseFocus(key);
      const pick = pickDailyFocus({ setup, recent: [], localDate: "2026-12-07", seed, override });
      expect(pick).toEqual({ focus: [key], source: "override" });
      const library: MatchExercise[] = Array.from({ length: 8 }, (_, i) => ({
        id: `legacy-${key}-${i}`, name: `Move ${i}`, equipment: "dumbbell", category: "strength",
        logType: "reps", difficulty: "beginner", variationGroup: null, parts: partsForFocus([key]),
        custom: false, imageStart: null, imagePeak: null, imageBg: null,
      }));
      const daily = buildDailyWorkout({ setup, focus: pick.focus, library, localDate: "2026-12-07", seed });
      expect(daily).toMatchObject({ focus: [key], title });
      expect(daily?.workout.moves.length).toBeGreaterThan(0);
      expect(DAILY_CHIPS.filter((chip) => pick.focus.length === 1 && pick.focus[0] === chip)).toEqual([]);
    },
  );

  it.each(DAILY_CHIPS)("a %s chip overrides today with just that focus", (key) => {
    expect(pickDailyFocus({ setup, recent: [], localDate: "2026-12-07", seed, override: [key] }))
      .toEqual({ focus: [key], source: "override" });
  });
});

describe("pickDailyFocus", () => {
  it("rotates by weekday without a setup", () => {
    // 2026-12-07 is a Monday.
    expect(weekdayIndex("2026-12-07")).toBe(0);
    expect(pickDailyFocus({ setup: null, recent: [], localDate: "2026-12-07", seed, override: null }).focus).toEqual(["glutes", "core"]);
    expect(pickDailyFocus({ setup: null, recent: [], localDate: "2026-12-08", seed, override: null }).focus).toEqual(["push"]);
    expect(pickDailyFocus({ setup: null, recent: [], localDate: "2026-12-09", seed, override: null }).focus).toEqual(["core"]);
    expect(pickDailyFocus({ setup: null, recent: [], localDate: "2026-12-10", seed, override: null }).focus).toEqual(["pull"]);
    expect(pickDailyFocus({ setup: null, recent: [], localDate: "2026-12-11", seed, override: null }).focus).toEqual(["full"]);
    expect(pickDailyFocus({ setup: null, recent: [], localDate: "2026-12-12", seed, override: null }).focus).toEqual(WEEKDAY_ROTATION[0]);
  });

  it("picks the body part trained least recently with a setup", () => {
    const recent = [
      { part: "chest_middle", day: "2026-12-06" },
      { part: "back_lats", day: "2026-12-05" },
      { part: "quads_rectus", day: "2026-12-04" },
      { part: "core_rectus", day: "2026-12-03" },
    ];
    expect(pickDailyFocus({ setup, recent, localDate: "2026-12-07", seed, override: null }).focus).toEqual(["core"]);
  });

  it("an untrained body part beats any trained one, ties stay stable for the day", () => {
    const recent = [{ part: "chest_middle", day: "2026-12-06" }, { part: "back_lats", day: "2026-12-06" }];
    const a = pickDailyFocus({ setup, recent, localDate: "2026-12-07", seed, override: null }).focus;
    expect([["legs"], ["core"]]).toContainEqual(a);
    expect(pickDailyFocus({ setup, recent, localDate: "2026-12-07", seed, override: null }).focus).toEqual(a);
  });

  it("today's swap wins", () => {
    expect(pickDailyFocus({ setup, recent: [], localDate: "2026-12-07", seed, override: ["arms"] })).toEqual({ focus: ["arms"], source: "override" });
  });

  it("seed is the same for the same member and day", () => {
    expect(dailyWorkoutSeed("user-1", "2026-12-07")).toBe(seed);
    expect(dailyWorkoutSeed("user-1", "2026-12-08")).not.toBe(seed);
  });
});

describe("push", () => {
  it("copy for a match and a plan", () => {
    expect(dailyWorkoutPushCopy({ kind: "match", name: "Push Day", minutes: 30, equipment: "No equipment" })).toEqual({
      title: "Today: Push Day 🔥",
      body: "30 min, no equipment. Tap to start, or pick another body part.",
    });
    expect(dailyWorkoutPushCopy({ kind: "match", name: "Pull", minutes: 45, equipment: equipmentText(setup) }).body).toBe("45 min, dumbbells. Tap to start, or pick another body part.");
    expect(dailyWorkoutPushCopy({ kind: "plan", plan: "Build Muscle", day: "Upper A", minutes: "40" }).title).toBe("Today: Build Muscle · Upper A");
  });

  const base = { localHour: 7, pushEnabled: true, settingEnabled: true, checkedInToday: false, loggedToday: false, restToday: false };
  it("sends only at 7 AM and only when nothing covers today", () => {
    expect(shouldSendDailyWorkoutPush(base)).toBe(true);
    expect(shouldSendDailyWorkoutPush({ ...base, localHour: 9 })).toBe(false);
    expect(shouldSendDailyWorkoutPush({ ...base, checkedInToday: true })).toBe(false);
    expect(shouldSendDailyWorkoutPush({ ...base, loggedToday: true })).toBe(false);
    expect(shouldSendDailyWorkoutPush({ ...base, restToday: true })).toBe(false);
    expect(shouldSendDailyWorkoutPush({ ...base, pushEnabled: false })).toBe(false);
    expect(shouldSendDailyWorkoutPush({ ...base, settingEnabled: false })).toBe(false);
  });
});
