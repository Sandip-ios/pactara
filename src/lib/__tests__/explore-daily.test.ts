import { describe, expect, it } from "vitest";
import raw from "./fixtures/match-library.json";
import {
  HOME_STORY_GROUPS,
  NO_SETUP,
  buildDailyWorkout,
  dailyCounts,
  dailyStoryCards,
  dailyViewerMeta,
  dailyWorkoutSeed,
  pickDailyFocus,
} from "../daily-workout";
import { allowedEquipment, focusTitle, type MatchExercise, type MatchSetup } from "../workout-match";
import type { SavedSplit } from "../training-split";
import { DAILY_NEEDS_TEXT, dailyEnoughExercises, dailyFallbackSetups, discoverDailyCards, toWallDaily } from "../explore/explore-daily";
import { dailyChoices } from "../explore/explore-similar";
import { LIKE_KEY } from "../explore/like-key";
import { dailyWorkoutQuery } from "../new-home-queries";
import { exploreDailyInputsKey } from "../../components/redesign/explore/use-explore-daily";
import {
  DISCOVER_DAILY,
  buildWall,
  chipsFor,
  dailyKey,
  dailyLineParts,
  dailyMatches,
  dailyNeedsText,
  dailySearchFocus,
  dailyTileSub,
  isBigAt,
  mosaicCells,
  searchDaily,
  toggleChip,
  type WallDaily,
  type WallExercise,
  type WallItem,
  type WallWorkout,
} from "../explore/explore-wall";

const library: MatchExercise[] = (
  raw as Omit<MatchExercise, "custom" | "imageStart" | "imagePeak" | "imageBg">[]
).map((e) => ({
  ...e,
  custom: false,
  imageStart: `start/${e.id}`,
  imagePeak: `peak/${e.id}`,
  imageBg: null,
}));
const byId = new Map(library.map((e) => [e.id, e]));
const DATE = "2026-12-26";
const USER = "0b6f8d5e-1111-4222-8333-444455556666";
const seed = dailyWorkoutSeed(USER, DATE);
const SETUPS: Record<string, MatchSetup | null> = {
  "no equipment, beginner": { equipment: ["bodyweight"], level: "beginner", goal: "muscle", minutes: 30 },
  "no equipment, intermediate": { equipment: ["bodyweight"], level: "intermediate", goal: "muscle", minutes: 30 },
  "dumbbells, beginner": { equipment: ["dumbbells"], level: "beginner", goal: "muscle", minutes: 30 },
  "dumbbells only": { equipment: ["dumbbells"], level: "intermediate", goal: "muscle", minutes: 45 },
  "full gym, beginner": { equipment: ["gym"], level: "beginner", goal: "muscle", minutes: 45 },
  "full gym": { equipment: ["gym"], level: "intermediate", goal: "muscle", minutes: 45 },
};
const cardsFor = (setup: MatchSetup | null, over: { split?: SavedSplit | null } = {}) =>
  discoverDailyCards({ setup, recent: [], localDate: DATE, seed, override: null, library, ...over });
const wallFor = (setup: MatchSetup | null) => toWallDaily(cardsFor(setup), (id) => byId.get(id), DATE);

describe("Discover's 11 workouts for today", () => {
  it("are these, in this order, with the names the member reads", () => {
    expect([...DISCOVER_DAILY]).toEqual([
      "chest", "back", "shoulders", "biceps", "triceps", "legs", "glutes", "core", "push", "pull", "full",
    ]);
    expect(DISCOVER_DAILY.map((k) => focusTitle([k]))).toEqual([
      "Chest", "Back", "Shoulders", "Biceps", "Triceps", "Legs", "Glutes", "Core", "Push", "Pull", "Full body",
    ]);
  });

  // Always 11, whatever the setup and the time. The fixture library needs a try beyond the member's own
  // setup for these (the step numbers are DAILY_STEPS); every other one is the member's own workout.
  it.each([
    ["no equipment, beginner", { shoulders: 1, biceps: 2, triceps: 1 }],
    ["no equipment, intermediate", { biceps: 2 }],
    ["dumbbells, beginner", {}],
    ["dumbbells only", {}],
    ["full gym, beginner", {}],
    ["full gym", {}],
  ])("%s: all 11 at 20, 30, 45 and 60 minutes, with 4 exercises or 3 for Biceps and Triceps", (name, steps) => {
    for (const minutes of [20, 30, 45, 60] as const) {
      const cards = cardsFor({ ...SETUPS[name]!, minutes });
      expect(cards.map((c) => c.key)).toEqual([...DISCOVER_DAILY]);
      for (const c of cards)
        expect(dailyCounts(c.daily.workout).exercises, c.key).toBeGreaterThanOrEqual(
          dailyEnoughExercises(c.focus[0]!),
        );
      expect(Object.fromEntries(cards.filter((c) => c.step > 0).map((c) => [c.key, c.step]))).toEqual(steps);
    }
  });
  it("no saved setup: all 11 too, and it counts as no equipment", () => {
    const cards = cardsFor(null);
    expect(cards.map((c) => c.key)).toEqual([...DISCOVER_DAILY]);
    expect(cards.find((c) => c.key === "biceps")?.needs).toBe("dumbbells");
  });

  it("a group nothing can build is left out, the others stay in order", () => {
    const noChest = library.filter((e) => !e.parts.some((p) => p.startsWith("chest")));
    const cards = discoverDailyCards({ setup: SETUPS["dumbbells only"]!, recent: [], localDate: DATE, seed, override: null, library: noChest });
    expect(cards.map((c) => c.key)).not.toContain("chest");
    expect(cards.map((c) => c.key)).toEqual(DISCOVER_DAILY.filter((k) => cards.some((c) => c.key === k)));
  });

  it("Home's row is unchanged: still its six groups, and each one is the very same workout on Discover", () => {
    expect(HOME_STORY_GROUPS).toEqual(["push", "pull", "legs", "full", "glutes", "core"]);
    for (const setup of [null, ...Object.values(SETUPS)]) {
      for (const override of [null, ["pull" as const], ["chest" as const, "back" as const]]) {
        const input = { setup, recent: [], localDate: DATE, seed, override, library };
        const home = dailyStoryCards(input);
        const discover = discoverDailyCards(input);
        for (const key of HOME_STORY_GROUPS) {
          const a = home.find((c) => c.key === key);
          const b = discover.find((c) => c.key === key);
          expect(b?.daily, key).toEqual(a?.daily);
          expect(b?.isToday, key).toBe(a?.isToday);
        }
        // Reading Discover's list picks nothing: today's pick is what it was.
        expect(pickDailyFocus(input)).toEqual(pickDailyFocus({ ...input }));
      }
    }
  });

  it("reads the same loaded data as Home's row: one cache entry for both", () => {
    expect(exploreDailyInputsKey(DATE)).toEqual(dailyWorkoutQuery(DATE).queryKey);
    expect(dailyWorkoutQuery(DATE).staleTime).toBe(5 * 60_000);
  });

  it("a split day: today's part is the split's own workout on both, the other groups are the plain ones", () => {
    // 2026-12-26 is a Saturday (weekday 5): a training day of this split.
    const split: SavedSplit = { split: "ppl", days: [5, 0, 2], startsOn: DATE };
    const input = { setup: SETUPS["full gym"]!, recent: [], localDate: DATE, seed, override: null, library, split };
    const pick = pickDailyFocus(input);
    const home = dailyStoryCards(input);
    const discover = discoverDailyCards(input);
    for (const key of HOME_STORY_GROUPS)
      expect(discover.find((c) => c.key === key)?.daily, key).toEqual(home.find((c) => c.key === key)?.daily);
    expect(pick.source).toBe("split");
    expect(discover.filter((c) => c.isToday).map((c) => c.key)).toEqual([pick.focus.join(",")]);
    // The split's own workout differs from the plain one of that group (its abs or calves), so this proves it is used.
    const plain = discoverDailyCards({ ...input, split: null }).find((c) => c.key === pick.focus.join(","));
    expect(discover.find((c) => c.isToday)?.daily.workout.signature).not.toBe(plain?.daily.workout.signature);
  });

  it("the same member and day always give the same 11; another day gives other ones", () => {
    const a = cardsFor(SETUPS["dumbbells only"]!);
    expect(cardsFor(SETUPS["dumbbells only"]!)).toEqual(a);
    const other = discoverDailyCards({ setup: SETUPS["dumbbells only"]!, recent: [], localDate: "2026-12-27", seed: dailyWorkoutSeed(USER, "2026-12-27"), override: null, library });
    expect(other.map((c) => c.daily.workout.signature)).not.toEqual(a.map((c) => c.daily.workout.signature));
  });

  it("the tile: one drawing each, a different one for each of the 11, exercises counted without the warm-up", () => {
    for (const setup of Object.values(SETUPS)) {
      const wall = wallFor(setup);
      expect(new Set(wall.map((d) => d.img)).size).toBe(wall.length);
      const cards = cardsFor(setup);
      wall.forEach((d, i) => {
        const w = cards[i]!.daily.workout;
        expect(d.img).toMatch(/^start\//);
        expect(w.moves.map((m) => `start/${m.exerciseId}`)).toContain(d.img);
        expect(d.exercises).toBe(w.moves.length);
        expect(d.drawings.length).toBe(Math.min(4, w.moves.length));
        expect(d.minutes).toBe(w.minutes);
      });
    }
    const none = wallFor(SETUPS["no equipment, beginner"]!);
    // Biceps is the one that needs dumbbells there, so "No equipment" leaves it out.
    expect(none.filter((d) => !dailyMatches(d, "none")).map((d) => d.focus)).toEqual(["biceps"]);
    expect(none.filter((d) => dailyMatches(d, "dumbbells")).map((d) => d.focus)).toEqual(["biceps"]);
    expect(none.some((d) => dailyMatches(d, "barbell") || dailyMatches(d, "beginner"))).toBe(false);
  });

  it("wording", () => {
    const d = wallFor(SETUPS["dumbbells only"]!)[0]!;
    expect(d.name).toBe("Chest");
    expect(dailyTileSub(d, false)).toBe("Today · 45 min");
    expect(dailyTileSub(d, true)).toBe("Today's workout · 45 min");
    expect(dailyLineParts(d)).toEqual(["Today", `${d.exercises} exercises`, "45 min"]);
  });

  it("has its own address letter, with the day in it", () => {
    const d = wallFor(SETUPS["dumbbells only"]!)[2]!;
    expect(dailyKey(d)).toBe("d.shoulders_2026-12-26");
    expect(LIKE_KEY.test(dailyKey(d))).toBe(true);
    expect(dailyKey({ ...d, date: "2026-12-27" })).not.toBe(dailyKey(d));
  });
});

/* ------------------------------- on the wall ------------------------------ */

const daily = (focus: WallDaily["focus"], gear: string[] = ["dumbbell", "bodyweight"]): WallDaily => ({
  focus,
  name: focusTitle([focus]),
  date: DATE,
  minutes: 45,
  exercises: 6,
  img: `start/${focus}`,
  img2: `peak/${focus}`,
  drawings: [`start/${focus}`],
  gear,
});
const ALL = DISCOVER_DAILY.map((k) => daily(k));
const MUSCLES = ["chest", "back", "shoulders", "biceps", "glutes", "quads", "abs", "triceps"];
const EXERCISES: WallExercise[] = Array.from({ length: 160 }, (_, i) => ({
  id: `x${i}`,
  name: `Move ${i}`,
  muscles: [MUSCLES[i % MUSCLES.length]!],
  equipment: ["dumbbell", "barbell", "bodyweight"][i % 3]!,
  level: i % 2 ? "beginner" : "intermediate",
  img: `a${i}`,
  img2: `b${i}`,
}));
const WORKOUTS = Array.from({ length: 8 }, (_, i) => ({
  code: `c${i}`,
  name: `Workout ${i}`,
  author: "Maya Lee",
  exercises: 5,
  minutes: 30,
  muscles: ["chest"],
  equipmentNames: ["dumbbell"],
  drawings: ["d"],
})) as unknown as WallWorkout[];
const wall = (over: Partial<Parameters<typeof buildWall>[0]> = {}) =>
  buildWall({ tab: "exercises", chips: [], meals: null, exercises: EXERCISES, daily: ALL, seed: "s", ...over });
const kinds = (items: WallItem[]) => items.map((x) => (x.kind === "hold" ? `hold:${x.holds}` : x.kind));
const dailyAt = (items: WallItem[]) => items.flatMap((x, i) => (x.kind === "daily" ? [i] : []));
const focusOf = (items: WallItem[]) => items.flatMap((x) => (x.kind === "daily" ? [x.daily.focus] : []));

describe("today's workouts on the Exercises tab", () => {
  it("no chip: the first tile (the big one) is one, then about every third until all 11 are placed, in order", () => {
    const items = wall({ workouts: WORKOUTS });
    const at = dailyAt(items);
    expect(at[0]).toBe(0);
    expect(isBigAt(0, items.length)).toBe(true);
    expect(focusOf(items)).toEqual([...DISCOVER_DAILY]);
    expect(at).toHaveLength(11);
    for (let i = 1; i < at.length; i++) {
      const gap = at[i]! - at[i - 1]!;
      expect(gap).toBeGreaterThanOrEqual(3);
      expect(gap).toBeLessThanOrEqual(5);
      // Only the first is a 2x2.
      expect(isBigAt(at[i]!, items.length)).toBe(false);
    }
    expect(at).toEqual([0, 5, 8, 11, 14, 19, 23, 26, 31, 35, 38]);
    // None shares an edge with another one, in the list or on the screen (beside it or right under it).
    const cells = mosaicCells(items.length);
    const box = (i: number) => ({ c: cells[i]!.col, r: cells[i]!.row, s: cells[i]!.big ? 2 : 1 });
    for (const a of at)
      for (const b of at) {
        if (a >= b) continue;
        const x = box(a), y = box(b);
        const cols = x.c < y.c + y.s && y.c < x.c + x.s, rows = x.r < y.r + y.s && y.r < x.r + x.s;
        const touch = (cols && (x.r + x.s === y.r || y.r + y.s === x.r)) || (rows && (x.c + x.s === y.c || y.c + y.s === x.c));
        expect(touch, `${a} and ${b}`).toBe(false);
      }
    // Members' workouts keep their own spots, about every 6 tiles.
    expect(items.flatMap((x, i) => (x.kind === "workout" ? [i] : [])).slice(0, 4)).toEqual([4, 10, 16, 22]);
  });

  it("never on Explore, Meals or Plans", () => {
    for (const tab of ["explore", "meals", "plans"] as const)
      expect(kinds(wall({ tab, pending: { daily: true } })).some((k) => k.includes("daily"))).toBe(false);
  });

  it("its chip is first, shows only these 11, and replaces Members' workouts", () => {
    const viewer = { meals: true, teen: false, workouts: WORKOUTS, daily: ALL };
    expect(chipsFor("exercises", [], viewer).map((c) => c.id).slice(0, 2)).toEqual(["today", "members"]);
    expect(chipsFor("explore", [], viewer).some((c) => c.id === "today")).toBe(false);
    const only = wall({ chips: ["today"], workouts: WORKOUTS });
    expect(kinds(only)).toEqual(Array(11).fill("daily"));
    expect(focusOf(only)).toEqual([...DISCOVER_DAILY]);
    expect(toggleChip(["today"], "members")).toEqual(["members"]);
    expect(toggleChip(["members", "chest"], "today")).toEqual(["chest", "today"]);
    // Both stay on the row while either is on; Beginner (which shows none) goes.
    const on = chipsFor("exercises", ["today"], viewer).map((c) => c.id);
    expect(on.slice(0, 2)).toEqual(["today", "members"]);
    expect(on).not.toContain("beginner");
    expect(on).toContain("arms");
    expect(chipsFor("exercises", ["members"], viewer).map((c) => c.id)).toContain("today");
    // Built and none: no chip. Not built yet: the chip is already there.
    expect(chipsFor("exercises", [], { ...viewer, daily: [] }).some((c) => c.id === "today")).toBe(false);
    expect(chipsFor("exercises", [], { ...viewer, daily: null }).some((c) => c.id === "today")).toBe(true);
  });

  it.each([
    ["chest", ["chest", "push"]],
    ["back", ["back", "pull"]],
    ["shoulders", ["shoulders", "push"]],
    ["arms", ["biceps", "triceps", "push", "pull"]],
    ["legs", ["legs"]],
    ["glutes", ["glutes"]],
    ["core", ["core"]],
  ])("the %s chip: its workouts come first, then exercises and members' workouts", (chip, expected) => {
    const items = wall({ chips: [chip], workouts: WORKOUTS });
    expect(kinds(items).slice(0, expected.length)).toEqual(Array(expected.length).fill("daily"));
    expect(focusOf(items)).toEqual(expected);
    expect(kinds(items).slice(expected.length).every((k) => k === "exercise" || k === "workout")).toBe(true);
    // With its own chip as well: only those.
    expect(focusOf(wall({ chips: ["today", chip] }))).toEqual(expected);
    expect(wall({ chips: ["today", chip] })).toHaveLength(expected.length);
  });

  it("Full body has no muscle chip", () => {
    for (const chip of ["chest", "back", "shoulders", "arms", "legs", "glutes", "core"])
      expect(dailyMatches(daily("full"), chip)).toBe(false);
  });

  it("an equipment chip keeps only the ones whose every exercise fits it; Beginner shows none", () => {
    const body = daily("core", ["bodyweight"]);
    const dumbbell = daily("chest", ["dumbbell", "bodyweight"]);
    const mixed = daily("back", ["dumbbell", "cable"]);
    const bar = daily("legs", ["barbell"]);
    const list = [dumbbell, mixed, bar, body];
    expect(focusOf(wall({ chips: ["today", "dumbbells"], daily: list }))).toEqual(["chest"]);
    expect(focusOf(wall({ chips: ["today", "barbell"], daily: list }))).toEqual(["legs"]);
    expect(focusOf(wall({ chips: ["today", "none"], daily: list }))).toEqual(["core"]);
    expect(focusOf(wall({ chips: ["none"], daily: list }))).toEqual(["core"]);
    expect(focusOf(wall({ chips: ["beginner"], daily: list }))).toEqual([]);
    expect(kinds(wall({ chips: ["beginner"], daily: list, pending: { daily: true } }))).not.toContain("hold:daily");
    expect(focusOf(wall({ chips: ["members"], daily: list, workouts: WORKOUTS }))).toEqual([]);
  });

  it("no holes in the mosaic, with and without chips", () => {
    for (const chips of [[], ["today"], ["today", "arms"], ["today", "chest"], ["chest"], ["arms", "dumbbells"], ["none"], ["today", "none"]]) {
      const items = wall({ chips, workouts: WORKOUTS });
      for (const total of new Set([items.length, Math.min(items.length, 36), Math.min(items.length, 72)])) {
        const cells = mosaicCells(total);
        const taken = new Set<string>();
        for (const c of cells)
          for (let dx = 0; dx < (c.big ? 2 : 1); dx++)
            for (let dy = 0; dy < (c.big ? 2 : 1); dy++) taken.add(`${c.col + dx},${c.row + dy}`);
        const rows = Math.max(0, ...cells.map((c) => c.row + (c.big ? 1 : 0)));
        for (let r = 1; r < rows; r++) for (let c = 1; c <= 3; c++) expect(taken.has(`${c},${r}`), `${chips}:${total}:${c},${r}`).toBe(true);
      }
    }
  });
});

describe("nothing moves while today's workouts are built", () => {
  it("their places are held and filled in place; every other tile stays where it was", () => {
    const before = wall({ daily: [], workouts: WORKOUTS, pending: { daily: true } });
    expect(kinds(before).filter((k) => k === "hold:daily")).toHaveLength(11);
    const after = wall({ workouts: WORKOUTS, keep: before.slice(0, 48).map((x) => x.key) });
    expect(focusOf(after)).toEqual([...DISCOVER_DAILY]);
    before.slice(0, 48).forEach((x, i) => {
      if (x.kind === "hold") expect(after[i]!.kind).toBe("daily");
      else expect(after[i]!.key).toBe(x.key);
    });
    // Built straight away gives the same wall as held and then filled.
    expect(after.slice(0, 48).map((x) => x.key)).toEqual(wall({ workouts: WORKOUTS }).slice(0, 48).map((x) => x.key));
    // Only the first 36 on the screen when they arrive: those stay, and the last two follow further down.
    const part = wall({ workouts: WORKOUTS, keep: before.slice(0, 36).map((x) => x.key) });
    expect(part.slice(0, 36).map((x) => x.key)).toEqual(after.slice(0, 36).map((x) => x.key));
    expect(focusOf(part)).toEqual([...DISCOVER_DAILY]);
  });

  it("with a muscle chip the leading places are held; ones that are left out are filled with exercises", () => {
    const before = wall({ chips: ["arms"], daily: [], pending: { daily: true } });
    expect(kinds(before).slice(0, 5)).toEqual(["hold:daily", "hold:daily", "hold:daily", "hold:daily", "exercise"]);
    const fewer = ALL.filter((d) => d.focus !== "biceps" && d.focus !== "pull");
    const after = wall({ chips: ["arms"], daily: fewer, keep: before.slice(0, 36).map((x) => x.key) });
    expect(kinds(after).slice(0, 5)).toEqual(["daily", "daily", "exercise", "exercise", "exercise"]);
    expect(after.slice(4, 36).map((x) => x.key)).toEqual(before.slice(4, 36).map((x) => x.key));
  });

  it("fewer than 11 (some left out): the spare places become exercises, nothing else moves", () => {
    const before = wall({ daily: [], pending: { daily: true } });
    const nine = ALL.slice(0, 9);
    const after = wall({ daily: nine, keep: before.slice(0, 48).map((x) => x.key) });
    expect(focusOf(after)).toEqual(nine.map((d) => d.focus));
    expect(kinds(after.slice(0, 48)).filter((k) => k.startsWith("hold"))).toEqual([]);
    before.slice(0, 48).forEach((x, i) => {
      if (x.kind !== "hold") expect(after[i]!.key).toBe(x.key);
    });
  });
});

describe("More like this and search for today's workouts", () => {
  it("All today: all 11 starting with the one tapped, open first; then its own group", () => {
    const tapped = ALL.find((d) => d.focus === "glutes")!;
    const { choices, open } = dailyChoices(tapped, ALL);
    expect(open).toBe("all");
    expect(choices.map((c) => c.label)).toEqual(["All today", "Legs and core"]);
    expect(choices[0]!.items.map((d) => d.focus)).toEqual(["glutes", "chest", "back", "shoulders", "biceps", "triceps", "legs", "core", "push", "pull", "full"]);
    expect(choices[1]!.items.map((d) => d.focus)).toEqual(["glutes", "legs", "core"]);
    expect(dailyChoices(ALL[0]!, ALL).choices[1]).toMatchObject({ label: "Upper body" });
    expect(dailyChoices(ALL[0]!, ALL).choices[1]!.items.map((d) => d.focus)).toEqual(["chest", "back", "shoulders", "biceps", "triceps"]);
    expect(dailyChoices(ALL[10]!, ALL).choices[1]!.items.map((d) => d.focus)).toEqual(["full", "push", "pull"]);
    expect(dailyChoices(ALL[10]!, ALL).choices[1]!.label).toBe("Combined");
    // A group with nothing else in it is left out.
    expect(dailyChoices(tapped, ALL.filter((d) => !["legs", "core"].includes(d.focus))).choices.map((c) => c.label)).toEqual(["All today"]);
  });

  it("searching a muscle finds its workout for today, as a whole word only", () => {
    expect(dailySearchFocus("chest")).toEqual(["chest"]);
    expect(dailySearchFocus("Biceps")).toEqual(["biceps"]);
    expect(dailySearchFocus("bicep curl")).toEqual(["biceps"]);
    expect(dailySearchFocus("full body")).toEqual(["full"]);
    expect(dailySearchFocus("abs")).toEqual(["core"]);
    expect(dailySearchFocus("gluten")).toEqual([]);
    expect(dailySearchFocus("pushup")).toEqual([]);
    expect(dailySearchFocus("salmon")).toEqual([]);
    expect(searchDaily(ALL, "chest and back").map((d) => d.focus)).toEqual(["chest", "back"]);
    expect(searchDaily(ALL.slice(1), "chest")).toEqual([]);
  });
});

describe("Discover always shows all 11: the tries after the member's own setup", () => {
  const base: MatchSetup = { equipment: ["bodyweight"], level: "beginner", goal: "muscle", minutes: 30 };
  const tries = (s: MatchSetup) => dailyFallbackSetups(s).map((t) => [t.step, t.setup.equipment.join("+"), t.setup.level]);
  const own = (setup: MatchSetup | null, key: (typeof DISCOVER_DAILY)[number], lib = library) =>
    buildDailyWorkout({ setup, focus: [key], library: lib, localDate: DATE, seed });
  const run = (setup: MatchSetup | null, lib = library) =>
    discoverDailyCards({ setup, recent: [], localDate: DATE, seed, override: null, library: lib });

  it("the order: one level up, plus dumbbells (own level, then up), a full gym (own level, then up)", () => {
    expect(tries(base)).toEqual([
      [1, "bodyweight", "intermediate"],
      [2, "bodyweight+dumbbells", "beginner"],
      [3, "bodyweight+dumbbells", "intermediate"],
      [4, "gym", "beginner"],
      [5, "gym", "intermediate"],
    ]);
    expect(tries({ ...base, equipment: ["bands"] }).slice(0, 3)).toEqual([
      [1, "bands", "intermediate"],
      [2, "bands+dumbbells", "beginner"],
      [3, "bands+dumbbells", "intermediate"],
    ]);
  });
  it("never advanced unless that is the member's own level, and a try that changes nothing is skipped", () => {
    expect(tries({ ...base, level: "intermediate" })).toEqual([
      [2, "bodyweight+dumbbells", "intermediate"],
      [4, "gym", "intermediate"],
    ]);
    expect(tries({ ...base, level: "advanced" })).toEqual([
      [2, "bodyweight+dumbbells", "advanced"],
      [4, "gym", "advanced"],
    ]);
    expect(tries({ ...base, equipment: ["dumbbells"] })).toEqual([
      [1, "dumbbells", "intermediate"],
      [4, "gym", "beginner"],
      [5, "gym", "intermediate"],
    ]);
    expect(tries({ ...base, equipment: ["gym"] })).toEqual([[1, "gym", "intermediate"]]);
    expect(tries({ ...base, equipment: ["gym"], level: "intermediate" })).toEqual([]);
    for (const s of Object.values(SETUPS)) for (const t of dailyFallbackSetups(s!)) {
      if (s!.level !== "advanced") expect(t.setup.level).not.toBe("advanced");
      expect(t.setup.minutes).toBe(s!.minutes);
      expect(t.setup.goal).toBe(s!.goal);
    }
  });
  it("uses the first try that gives enough, and it is exactly what the shared builder gives that setup", () => {
    for (const setup of [null, ...Object.values(SETUPS)]) {
      const s = setup ?? NO_SETUP;
      for (const card of run(setup)) {
        if (card.step === 0) continue;
        const list = dailyFallbackSetups(s);
        const used = list.find((t) => t.step === card.step)!;
        const size = (d: ReturnType<typeof own>) => (d ? dailyCounts(d.workout).exercises : 0);
        // Every earlier try, the member's own included, gave fewer than this muscle needs.
        const enough = dailyEnoughExercises(card.focus[0]!);
        expect(size(own(setup, card.key as never)), card.key).toBeLessThan(enough);
        for (const t of list) {
          if (t.step >= card.step) break;
          expect(size(own(t.setup, card.key as never)), `${card.key} step ${t.step}`).toBeLessThan(enough);
        }
        expect(card.daily.workout).toEqual(own(used.setup, card.key as never)!.workout);
      }
    }
  });
  it("a workout with enough exercises on the member's own setup stays exactly as it is", () => {
    for (const setup of [null, ...Object.values(SETUPS)]) {
      for (const card of run(setup)) {
        const mine = own(setup, card.key as never);
        if (!mine || dailyCounts(mine.workout).exercises < dailyEnoughExercises(card.focus[0]!)) continue;
        expect(card.step).toBe(0);
        expect(card.needs).toBeNull();
        expect(card.daily).toEqual(mine);
      }
    }
  });
  it("when nothing gives enough: the most exercises, 3 at least, the earliest try on a tie; under 3 it is left out", () => {
    // A library where triceps has only three moves a beginner without equipment may do, and nothing else at all.
    const tri = library.filter((e) => e.parts.some((p) => p.startsWith("triceps")));
    const pool = (n: number) => {
      const body = tri.filter((e) => e.equipment === "bodyweight").slice(0, n).map((e) => ({ ...e, difficulty: "beginner" }));
      return [...library.filter((e) => !tri.includes(e)), ...body];
    };
    const three = run(base, pool(3)).find((c) => c.key === "triceps");
    if (own(base, "triceps", pool(3))) {
      expect(three?.step).toBe(0);
      expect(dailyCounts(three!.daily.workout).exercises).toBe(dailyCounts(own(base, "triceps", pool(3))!.workout).exercises);
    }
    expect(run(base, pool(0)).some((c) => c.key === "triceps")).toBe(false);
    for (const n of [1, 2, 3]) for (const c of run(base, pool(n))) {
      if (!(HOME_STORY_GROUPS as string[]).includes(c.key)) expect(dailyCounts(c.daily.workout).exercises, c.key).toBeGreaterThanOrEqual(3);
    }
  });
  it("three exercises on a dumbbell setup are enough for Biceps and Triceps, with no Needs text", () => {
    const setup = SETUPS["dumbbells, beginner"]!;
    for (const key of ["biceps", "triceps"] as const) {
      const full = own(setup, key)!;
      const keep = new Set(full.workout.moves.slice(0, 3).map((m) => m.exerciseId));
      const thin = library.filter(
        (e) => !e.parts.some((p) => p.startsWith(key)) || keep.has(e.id),
      );
      const mine = own(setup, key, thin);
      expect(mine, key).not.toBeNull();
      expect(dailyCounts(mine!.workout).exercises, key).toBe(3);
      const card = run(setup, thin).find((c) => c.key === key);
      expect(card?.step, key).toBe(0);
      expect(card?.needs, key).toBeNull();
      expect(card?.daily.workout, key).toEqual(mine!.workout);
    }
    expect(dailyEnoughExercises("chest")).toBe(4);
    expect(dailyEnoughExercises("biceps")).toBe(3);
    expect(dailyEnoughExercises("triceps")).toBe(3);
  });
  it("the six shared with Home, and today's pick, stay the very same workout even with 3 exercises", () => {
    // Thin the library so that Home's own Pull has 3 exercises for a beginner without equipment.
    const pulls = library.filter((e) => e.equipment === "bodyweight" && (e.difficulty ?? "beginner") === "beginner" && own(base, "pull")!.workout.moves.some((m) => m.exerciseId === e.id));
    let lib = library;
    let home = own(base, "pull", lib);
    for (const drop of pulls) {
      if (!home || dailyCounts(home.workout).exercises <= 3) break;
      const next = lib.filter((e) => e.id !== drop.id);
      const built = own(base, "pull", next);
      if (!built || dailyCounts(built.workout).exercises < 3) continue;
      lib = next;
      home = built;
    }
    for (const [setup, l] of [[base, lib], [null, lib], ...Object.values(SETUPS).map((s) => [s, library] as const)] as const) {
      for (const override of [null, ["chest" as const], ["biceps" as const]]) {
        const input = { setup, recent: [], localDate: DATE, seed, override, library: l };
        const homeRow = dailyStoryCards(input);
        const discover = discoverDailyCards(input);
        for (const h of homeRow) {
          const d = discover.find((c) => c.key === h.key);
          if (!d) continue; // a combined pick ("glutes,core") is not one of Discover's 11
          expect(d.step, h.key).toBe(0);
          expect(d.daily, h.key).toEqual(h.daily);
          expect(d.needs, h.key).toBeNull();
        }
      }
    }
  });
  it("one of the six that cannot be built at all does get the tries", () => {
    const noBodyCore = library.filter((e) => !(e.equipment === "bodyweight" && e.parts.some((p) => p.startsWith("core") || p.startsWith("abs"))));
    const input = { setup: base, recent: [], localDate: DATE, seed, override: null, library: noBodyCore };
    if (!dailyStoryCards(input).some((c) => c.key === "core")) {
      const core = discoverDailyCards(input).find((c) => c.key === "core");
      expect(core?.step).toBeGreaterThan(0);
      expect(core?.needs).not.toBeNull();
    }
  });
  it("the same member and day give the same 11, tries included", () => {
    for (const setup of [null, ...Object.values(SETUPS)]) expect(run(setup)).toEqual(run(setup));
  });
  it("nothing is saved or changed: the setup, the shared no-setup default and Home's row are as they were", () => {
    const frozen = JSON.stringify(NO_SETUP);
    for (const setup of [null, ...Object.values(SETUPS)]) {
      const before = JSON.stringify(setup);
      const home = JSON.stringify(dailyStoryCards({ setup, recent: [], localDate: DATE, seed, override: null, library }));
      run(setup);
      expect(JSON.stringify(setup)).toBe(before);
      expect(JSON.stringify(dailyStoryCards({ setup, recent: [], localDate: DATE, seed, override: null, library }))).toBe(home);
    }
    expect(JSON.stringify(NO_SETUP)).toBe(frozen);
    expect(NO_SETUP).toEqual({ equipment: ["bodyweight"], level: "beginner", goal: "muscle", minutes: 30 });
  });
});

describe("what a workout needs", () => {
  const all = [null, ...Object.values(SETUPS)];
  it("the words match the exercises: nothing needs equipment its line does not mention", () => {
    for (const setup of all) for (const minutes of [20, 30, 45, 60] as const) {
      const s = setup ? { ...setup, minutes } : null;
      const cards = cardsFor(s);
      const wall = toWallDaily(cards, (id) => byId.get(id), DATE);
      const has = allowedEquipment(s?.equipment ?? []);
      for (const card of cards) {
        const missing = [...new Set(card.daily.workout.moves.map((m) => byId.get(m.exerciseId)!.equipment).filter((e) => !has.has(e)))];
        const w = wall.find((x) => x.focus === card.key)!;
        if (!missing.length) expect(w.needs, card.key).toBeNull();
        else if (missing.every((e) => e === "dumbbell")) expect(w.needs, card.key).toBe("dumbbells");
        else expect(w.needs, card.key).toBe("gym");
        // The viewer's line says the same; a raised level alone adds nothing.
        expect(dailyViewerMeta(card.daily).endsWith(w.needs ? DAILY_NEEDS_TEXT[w.needs] : card.daily.equipment)).toBe(true);
        if (!w.needs) expect(card.daily.equipment).toBe(memberLine(s));
      }
    }
  });
  /** The equipment line Home's viewer shows this member. */
  const memberLine = (s: MatchSetup | null) =>
    buildDailyWorkout({ setup: s, focus: ["legs"], library, localDate: DATE, seed })!.equipment;
  it("the line, the tile, the label and the search row", () => {
    const d = (needs: WallDaily["needs"]): WallDaily => ({ focus: "chest", name: "Chest", date: DATE, minutes: 30, exercises: 6, img: null, img2: null, drawings: [], gear: ["dumbbell"], needs });
    expect(dailyLineParts(d("dumbbells")).join(" · ")).toBe("Today · 6 exercises · 30 min · Needs dumbbells");
    expect(dailyLineParts(d("gym")).join(" · ")).toBe("Today · 6 exercises · 30 min · Needs a gym");
    expect(dailyLineParts(d(null)).join(" · ")).toBe("Today · 6 exercises · 30 min");
    expect(dailyTileSub(d("dumbbells"), false)).toBe("Dumbbells · 30 min");
    expect(dailyTileSub(d("gym"), false)).toBe("Gym · 30 min");
    expect(dailyTileSub(d("dumbbells"), true)).toBe("Today's workout · Needs dumbbells");
    expect(dailyTileSub(d("gym"), true)).toBe("Today's workout · Needs a gym");
    expect(dailyTileSub(d(null), false)).toBe("Today · 30 min");
    expect(dailyTileSub(d(null), true)).toBe("Today's workout · 30 min");
    expect(dailyNeedsText(d("dumbbells"))).toBe("Needs dumbbells");
    expect(dailyNeedsText(d(null))).toBeNull();
  });
  it("equipment chips judge by the real exercises: No equipment never shows a workout that needs dumbbells", () => {
    for (const setup of all) {
      const wall = wallFor(setup);
      for (const w of wall) {
        if (dailyMatches(w, "none")) {
          expect(w.gear.every((g) => g === "bodyweight"), w.focus).toBe(true);
          expect(w.needs ?? null, w.focus).toBeNull();
        }
        if (w.needs === "dumbbells") expect(w.gear).toContain("dumbbell");
      }
    }
    const biceps = wallFor(SETUPS["no equipment, beginner"]!).find((w) => w.focus === "biceps")!;
    expect(biceps.needs).toBe("dumbbells");
    expect(dailyMatches(biceps, "none")).toBe(false);
  });
});
