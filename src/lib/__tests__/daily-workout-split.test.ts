import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import raw from "./fixtures/match-library.json";
import golden from "./fixtures/daily-workout-golden.json";
import { HOME_STORY_GROUPS, buildDailyWorkout, dailyStoryCards, dailyWorkoutSeed, pickDailyFocus, type RecentPart } from "../daily-workout";
import { isAbsMove, isStandingCalfRaise, type FocusKey, type MatchExercise, type MatchSetup } from "../workout-match";
import type { SavedSplit } from "../training-split";

const library: MatchExercise[] = (raw as Omit<MatchExercise, "custom" | "imageStart" | "imagePeak" | "imageBg">[]).map((e) => ({ ...e, custom: false, imageStart: null, imagePeak: null, imageBg: null }));
const byId = new Map(library.map((e) => [e.id, e]));
const setups: (MatchSetup | null)[] = [
  null,
  { equipment: ["gym"], level: "intermediate", goal: "muscle", minutes: 60 },
  { equipment: ["dumbbells"], level: "beginner", goal: "fat", minutes: 30 },
  { equipment: ["bodyweight"], level: "beginner", goal: "active", minutes: 20 },
  { equipment: ["kettlebells", "bands"], level: "advanced", goal: "strength", minutes: 45 },
  { equipment: ["gym"], level: "beginner", goal: "muscle", minutes: null },
];
const users = ["0b6f8d5e-1111-4222-8333-444455556666", "f3a1c2d4-aaaa-4bbb-8ccc-ddddeeeeffff"];
const dates = ["2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27"];
const recents: RecentPart[][] = [[], [{ part: "chest_middle", day: "2026-12-20" }, { part: "back_lats", day: "2026-12-19" }, { part: "core_rectus", day: "2026-12-18" }]];
const overrides: (FocusKey[] | null)[] = [null, ["chest", "back"], ["back_bis"]];

describe("members without a training split", () => {
  // The hashes were recorded from the code before training splits existed, and again when gym-only
  // gear and the hip thrust or glute bridge rule came in (gym workouts without glutes kept theirs).
  it("get exactly the daily workout they got before", () => {
    const out: Record<string, string> = {};
    for (const [si, setup] of setups.entries()) for (const u of users) for (const d of dates) for (const [ri, recent] of recents.entries()) for (const [oi, override] of overrides.entries()) {
      if (oi > 0 && (ri > 0 || d !== "2026-12-23")) continue;
      const seed = dailyWorkoutSeed(u, d);
      const input = { setup, recent, localDate: d, seed, override, library };
      const pick = pickDailyFocus(input);
      const daily = buildDailyWorkout({ setup, focus: pick.focus, library, localDate: d, seed });
      const cards = dailyStoryCards(input);
      out[`${si}|${u.slice(0, 2)}|${d}|${ri}|${oi}`] = createHash("sha256").update(JSON.stringify({ pick, daily, cards })).digest("hex").slice(0, 16);
      // An explicit "no split" and a split that hasn't started yet change nothing either.
      expect(dailyStoryCards({ ...input, split: null })).toEqual(cards);
      expect(dailyStoryCards({ ...input, split: { split: "ppl", days: [0, 1, 2], startsOn: "2027-01-01" } })).toEqual(cards);
    }
    expect(Object.keys(out)).toHaveLength(192);
    expect(out).toEqual(golden);
  }, 120_000);
});

describe("members with a training split", () => {
  // 2026-12-23 is a Wednesday: Upper Wed, Lower Fri, Upper Sat, Lower Mon.
  const split: SavedSplit = { split: "ul", days: [2, 4, 5, 0], startsOn: "2026-12-23" };
  const setup: MatchSetup = { equipment: ["gym"], level: "intermediate", goal: "muscle", minutes: 60 };
  const user = users[0]!;
  const base = (localDate: string) => ({ setup, recent: [] as RecentPart[], localDate, seed: dailyWorkoutSeed(user, localDate), override: null as FocusKey[] | null, library, split });

  it("today's workout is the split's part with its abs and calves", () => {
    const pick = pickDailyFocus(base("2026-12-23"));
    expect(pick).toEqual({ focus: ["upper"], source: "split", split: { part: "Upper", abs: true, calves: true, calfSets: 3 } });
    const cards = dailyStoryCards(base("2026-12-23"));
    expect(cards.filter((c) => c.isToday)).toHaveLength(1);
    expect(cards[0]).toMatchObject({ isToday: true, key: "upper", focus: ["upper"] });
    expect(cards[0]!.daily.title).toBe("Upper");
    const moves = cards[0]!.daily.workout.moves;
    expect(moves).toHaveLength(9);
    expect(isStandingCalfRaise(byId.get(moves.at(-3)!.exerciseId)!)).toBe(true);
    expect(moves.slice(-2).every((m) => isAbsMove(byId.get(m.exerciseId)!))).toBe(true);
    expect(cards.slice(1).map((c) => c.key)).toEqual(HOME_STORY_GROUPS);
    // The other groups are the same workouts a member without a split sees.
    const plain = dailyStoryCards({ ...base("2026-12-23"), split: null });
    for (const c of cards.slice(1)) expect(c.daily).toEqual(plain.find((p) => p.key === c.key)!.daily);
    // Same card on a refresh.
    expect(dailyStoryCards(base("2026-12-23"))).toEqual(cards);
  });
  it("a split part that is also a Home group replaces that group", () => {
    const ppl: SavedSplit = { split: "ppl", days: [2, 4, 6], startsOn: "2026-12-23" };
    const cards = dailyStoryCards({ ...base("2026-12-23"), split: ppl });
    expect(cards.map((c) => c.key)).toEqual(["push", "pull", "legs", "full", "glutes", "core"]);
    expect(cards[0]!.isToday).toBe(true);
    expect(isAbsMove(byId.get(cards[0]!.daily.workout.moves.at(-1)!.exerciseId)!)).toBe(true);
  });
  it("on a split rest day the other groups show and none is today", () => {
    const pick = pickDailyFocus(base("2026-12-24"));
    expect(pick).toEqual({ focus: [], source: "split-rest" });
    const cards = dailyStoryCards(base("2026-12-24"));
    expect(cards.map((c) => c.key)).toEqual(HOME_STORY_GROUPS);
    expect(cards.some((c) => c.isToday)).toBe(false);
    const plain = dailyStoryCards({ ...base("2026-12-24"), split: null });
    for (const c of cards) expect(c.daily).toEqual(plain.find((p) => p.key === c.key)!.daily);
  });
  it("a manual swap for the day still wins, on training and rest days", () => {
    for (const day of ["2026-12-23", "2026-12-24"]) {
      const input = { ...base(day), override: ["glutes"] as FocusKey[] };
      expect(pickDailyFocus(input)).toEqual({ focus: ["glutes"], source: "override" });
      expect(dailyStoryCards(input)).toEqual(dailyStoryCards({ ...input, split: null }));
    }
  });
  it("the 7 AM push skips a split rest day before it claims the send, and after a plan", () => {
    const hook = readFileSync(new URL("../../routes/api/public/hooks/daily-workout.ts", import.meta.url), "utf8");
    const rest = hook.indexOf('if (pick.source === "split-rest") continue;');
    expect(rest).toBeGreaterThan(hook.indexOf("if (plan) {"));
    expect(rest).toBeLessThan(hook.indexOf("claim_daily_workout_push"));
    expect(hook).toContain("split: inputs.split");
  });
  it("a 7th day is a Mobility workout", () => {
    const week: SavedSplit = { split: "ppl", days: [2, 3, 4, 5, 6, 0, 1], startsOn: "2026-12-23" };
    const cards = dailyStoryCards({ ...base("2026-12-29"), split: week });
    expect(cards[0]).toMatchObject({ isToday: true, key: "mobility" });
    expect(cards[0]!.daily.title).toBe("Mobility");
    expect(cards[0]!.daily.workout.moves).toHaveLength(8);
  });
});
