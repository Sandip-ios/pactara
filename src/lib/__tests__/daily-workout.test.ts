import { describe, expect, it } from "vitest";
import {
  DAILY_CHIPS,
  HOME_STORY_GROUPS,
  WEEKDAY_ROTATION,
  buildDailyWorkout,
  dailyStoryCards,
  dailyStoryCoverId,
  dailyStoryMeta,
  dailyViewerMeta,
  dailyViewerStep,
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

describe("story row", () => {
  const day = "2026-12-07";
  const library: MatchExercise[] = FOCUSES.flatMap((f) =>
    Array.from({ length: 8 }, (_, i) => ({
      id: `${f.key}-${i}`, name: `${f.title} ${i}`, equipment: "dumbbell", category: "strength",
      logType: "reps" as const, difficulty: "beginner" as const, variationGroup: null, parts: [...f.parts],
      custom: false, imageStart: i % 2 ? `${f.key}-${i}.png` : null, imagePeak: null, imageBg: null,
    })),
  );
  const base = { setup, recent: [], localDate: day, seed, library };

  it("shows Push, Pull, Legs, Full body, Glutes, Core without touching DAILY_CHIPS", () => {
    expect(HOME_STORY_GROUPS).toEqual(["push", "pull", "legs", "full", "glutes", "core"]);
    expect(HOME_STORY_GROUPS.map((k) => focusTitle([k]))).toEqual(["Push", "Pull", "Legs", "Full body", "Glutes", "Core"]);
    expect(DAILY_CHIPS).toHaveLength(12);
  });

  it.each(HOME_STORY_GROUPS)("today's pick %s moves to the front and is not repeated: 6 cards", (key) => {
    const cards = dailyStoryCards({ ...base, override: [key] });
    expect(cards.map((c) => c.key)).toEqual([key, ...HOME_STORY_GROUPS.filter((k) => k !== key)]);
    expect(cards.map((c) => c.isToday)).toEqual([true, false, false, false, false, false]);
  });

  it.each<FocusKey>(["arms", "chest", "back", "shoulders", "biceps", "triceps"])("today's pick %s outside the 6 gets its own card in front: 7 cards", (key) => {
    const cards = dailyStoryCards({ ...base, override: [key] });
    expect(cards.map((c) => c.key)).toEqual([key, ...HOME_STORY_GROUPS]);
    expect(cards.filter((c) => c.isToday).map((c) => c.key)).toEqual([key]);
  });

  it("a combined pick leads and all 6 groups still follow: 7 cards", () => {
    const cards = dailyStoryCards({ ...base, override: ["glutes", "core"] });
    expect(cards[0]).toMatchObject({ key: "glutes,core", focus: ["glutes", "core"], isToday: true });
    expect(cards.slice(1).map((c) => c.key)).toEqual(HOME_STORY_GROUPS);
  });

  it("without an override the picked focus leads and each card has its chip title", () => {
    const today = pickDailyFocus({ setup, recent: [], localDate: day, seed, override: null }).focus;
    const cards = dailyStoryCards({ ...base, override: null });
    expect(cards[0]).toMatchObject({ focus: today, isToday: true });
    expect(cards.slice(1).map((c) => c.key)).toEqual(HOME_STORY_GROUPS.filter((k) => k !== today.join(",")));
    for (const card of cards) expect(card.daily.title).toBe(focusTitle(card.focus));
  });

  it("builds each card's workout with its own focus, same seed and setup", () => {
    for (const card of dailyStoryCards({ ...base, override: null })) {
      expect(card.daily).toEqual(buildDailyWorkout({ setup, focus: card.focus, library, localDate: day, seed }));
      expect(card.daily.focus).toEqual(card.focus);
    }
    expect(dailyStoryCards({ ...base, override: null })).toEqual(dailyStoryCards({ ...base, override: null }));
  });

  it("leaves out a group the library cannot fill", () => {
    const noCore = library.filter((e) => !e.id.startsWith("core-"));
    const keys = dailyStoryCards({ ...base, library: noCore, override: ["push"] }).map((c) => c.key);
    expect(keys[0]).toBe("push");
    expect(keys).not.toContain("core");
  });

  it("words the card and viewer meta lines", () => {
    const card = dailyStoryCards({ ...base, override: ["legs"] })[0]!;
    // A warm-up is not an exercise: both lines count the main moves only.
    const moves = card.daily.workout.moves;
    const sets = moves.reduce((n, m) => n + m.dose.sets, 0);
    expect(dailyStoryMeta(card.daily.workout)).toBe(`${card.daily.workout.minutes} min · ${moves.length} moves`);
    expect(dailyViewerMeta(card.daily)).toBe(`${moves.length} exercises · ${sets} sets · ${card.daily.workout.minutes} min · Dumbbells`);
  });

  it("picks a pictured move for the cover and avoids one already used", () => {
    const w = dailyStoryCards({ ...base, override: ["legs"] })[0]!.daily.workout;
    const has = (id: string) => !!library.find((e) => e.id === id)?.imageStart;
    const first = dailyStoryCoverId(w, has);
    expect(first && has(first)).toBe(true);
    const second = dailyStoryCoverId(w, has, new Set([first!]));
    expect(second && has(second)).toBe(true);
    expect(dailyStoryCoverId(w, () => false)).toBeNull();
  });

  it("viewer navigation stops at the first and last card", () => {
    expect(dailyViewerStep(0, -1, 12)).toBe(0);
    expect(dailyViewerStep(0, 1, 12)).toBe(1);
    expect(dailyViewerStep(5, -1, 12)).toBe(4);
    expect(dailyViewerStep(11, 1, 12)).toBe(11);
    expect(dailyViewerStep(0, 1, 1)).toBe(0);
    expect(dailyViewerStep(0, 1, 0)).toBe(-1);
  });
});
