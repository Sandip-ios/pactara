import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";

const admin = {
  rpc: async () => ({ data: true, error: null }),
  from: () => ({
    select: () => ({ eq: () => ({ limit: async () => ({ data: [], error: null }) }) }),
  }),
};
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: admin }));

import type { DiscoverCard } from "../discover-workouts";
import { MEAL_PLAN_CATALOG } from "../meal-plans/content.server";
import { EXPLORE_PLAN_PHOTOS_KEY, explorePlanPhotosKey } from "../explore/explore-cache";
import { searchWallMeals, type WallMeal } from "../explore/explore-meals";
import {
  PLAN_PHOTO,
  PLAN_PHOTO_NAMES,
  pickPlanPhotos,
  planKey,
  planLineParts,
  plansApart,
  plansInTurn,
  planTileSub,
  type WallPlan,
} from "../explore/explore-plans";
import { planChoices, workoutChoices } from "../explore/explore-similar";
import {
  BLOCK,
  buildWall,
  chipsFor,
  LIKE_KEY,
  mosaicCells,
  tabFromLink,
  toggleChip,
  toWallWorkout,
  workoutBy,
  workoutLineParts,
  type WallExercise,
  type WallItem,
  type WallWorkout,
} from "../explore/explore-wall";
import { exploreIndex, loadExplorePlanPhotos } from "../explore/explore.server";

const root = process.cwd();

/** Every workout plan the app ships: the rows the migrations put into public.plans. */
function livePlans(): { slug: string; name: string }[] {
  const dir = join(root, "drizzle", "migrations");
  const out = new Map<string, string>();
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = readFileSync(join(dir, file), "utf8");
    let at = sql.search(/INSERT INTO public\.plans\s*\(/i);
    while (at >= 0) {
      const end = sql.indexOf(";\n", at);
      const block = sql.slice(at, end < 0 ? undefined : end);
      for (const row of block.matchAll(/^\s*\('([a-z0-9-]+)',\s*'([^']+)',/gm)) out.set(row[1]!, row[2]!);
      const next = sql.slice(at + 10).search(/INSERT INTO public\.plans\s*\(/i);
      at = next < 0 ? -1 : at + 10 + next;
    }
  }
  return [...out].map(([slug, name]) => ({ slug, name }));
}

describe("workout plan photos", () => {
  const plans = livePlans();
  it("finds the live plans in the migrations", () => {
    expect(plans).toHaveLength(18);
    expect(plans.map((p) => p.name)).toContain("Gym Upper / Lower");
  });
  it("every live plan has its own photo, with small versions (fails when a new plan has none)", () => {
    for (const plan of plans) {
      const photo = PLAN_PHOTO[plan.slug];
      expect(photo, `${plan.name} (${plan.slug}) has no photo in PLAN_PHOTO`).toBeDefined();
      if (!photo) continue;
      expect(photo[1]).toBeGreaterThanOrEqual(0);
      expect(photo[1]).toBeLessThanOrEqual(100);
      for (const folder of ["plan-setup", "plan-photos-s", "plan-photos-m"])
        expect(existsSync(join(root, "public", folder, `${photo[0]}.webp`)), `${folder}/${photo[0]}.webp`).toBe(true);
    }
  });
  it("uses the approved photo and focus point for the 14 plans José listed", () => {
    expect(PLAN_PHOTO).toMatchObject({
      "build-muscle": ["muscle", 84],
      "first-5k": ["run", 88],
      "glute-builder": ["glutes", 72],
      "strength-foundations": ["strong", 84],
      "lose-fat": ["fat", 86],
      "daily-mobility": ["mob", 86],
      "gym-glutes": ["legs", 46],
      "walk-strength": ["move", 84],
      "muscle-3-days": ["chest", 50],
      "kettlebell-burn": ["full", 55],
      "gym-upper-lower": ["upper", 14],
      "home-no-equipment": ["mat", 50],
      "gym-first-steps": ["gym", 88],
      "glutes-at-home": ["band", 50],
    });
  });
  it("small tiles never get a full-size photo: the small folders hold exactly the photos in use, and they are small", () => {
    for (const folder of ["plan-photos-s", "plan-photos-m"]) {
      const files = readdirSync(join(root, "public", folder)).sort();
      expect(files).toEqual(PLAN_PHOTO_NAMES.map((n) => `${n}.webp`));
      for (const f of files) {
        const bytes = readFileSync(join(root, "public", folder, f)).length;
        expect(bytes, `${folder}/${f}`).toBeLessThan(folder.endsWith("-s") ? 6_000 : 16_000);
      }
    }
  });
});

const wp = (slug: string, over: Partial<WallPlan> = {}): WallPlan => ({
  kind: "workout",
  slug,
  name: slug,
  weeks: 8,
  goals: [{ id: "muscle", label: "Build muscle" }],
  place: "home",
  days: 5,
  minutes: "40",
  equipment: "Dumbbells",
  level: "Beginner",
  photo: PLAN_PHOTO[slug] ?? [slug, 50],
  ...over,
});
const mp = (slug: string, over: Partial<WallPlan> = {}): WallPlan => ({
  kind: "meal",
  slug,
  name: slug,
  weeks: 4,
  goals: [{ id: "fat", label: "Lose fat" }],
  place: null,
  diet: "Classic",
  photos: ["a", "b", "c", "d"],
  ...over,
});
const PLANS: WallPlan[] = [
  wp("w1"),
  wp("w2", { goals: [{ id: "fat", label: "Lose fat" }], place: "gym", equipment: "Gym", days: 3 }),
  wp("w3", { goals: [{ id: "glutes", label: "Build glutes" }], days: 4 }),
  wp("w4", { goals: [{ id: "start", label: "Just starting" }], place: null }),
  mp("m1"),
  mp("m2", { goals: [{ id: "healthy", label: "Eat healthier" }], diet: "Vegan" }),
  mp("m3", { goals: [{ id: "muscle", label: "Build muscle" }] }),
];
const meal = (i: number): WallMeal => ({
  s: `meal-${i}`,
  n: `Meal ${i}`,
  t: (["b", "l", "d", "s"] as const)[i % 4]!,
  m: 20,
  k: 500,
  p: 30,
  i: ["Chicken", "Tofu", "Salmon", "Beans", "Eggs"][i % 5]!,
  f: "",
  c: "aaaaaa",
});
const ex = (i: number): WallExercise => ({
  id: `ex-${i}`,
  name: `Exercise ${i}`,
  muscles: [["glutes", "chest", "back", "abs", "quads"][i % 5]!],
  equipment: ["dumbbell", "barbell", "bodyweight"][i % 3]!,
  level: "beginner",
  img: "a.png",
  img2: i % 2 ? "b.png" : null,
});
const card = (i: number, over: Partial<DiscoverCard> = {}): WallWorkout =>
  toWallWorkout({
    code: `code${String(i).padStart(4, "0")}`,
    name: `Workout ${i}`,
    pactara: false,
    author: "Maya Lindqvist",
    coverUrl: null,
    drawing: null,
    drawings: ["1.png", "2.png", "3.png", "4.png"],
    exercises: 5,
    minutes: 40,
    equipment: "dumbbells",
    muscles: ["glutes"],
    exerciseNames: [],
    equipmentNames: ["dumbbell", "bodyweight"],
    saves: 0,
    savesWeek: 0,
    didIt: 0,
    createdAt: "2026-12-01T00:00:00Z",
    myCopyId: null,
    myCopyEdited: false,
    ...over,
  })!;
const MEALS = Array.from({ length: 120 }, (_, i) => meal(i));
const EXERCISES = Array.from({ length: 120 }, (_, i) => ex(i));
const WORKOUTS = Array.from({ length: 20 }, (_, i) => card(i));
const kinds = (items: WallItem[]) => items.map((x) => x.kind[0]).join("");
const explore = (over: Partial<Parameters<typeof buildWall>[0]> = {}) =>
  buildWall({ tab: "explore", chips: [], meals: MEALS, exercises: EXERCISES, plans: PLANS, workouts: WORKOUTS, seed: "u:2026-12-26", ...over });

describe("tabs, old links and addresses", () => {
  it("old links open the right tab", () => {
    expect(tabFromLink("plans")).toBe("plans");
    expect(tabFromLink("meals")).toBe("meals");
    expect(tabFromLink("workouts")).toBe("exercises");
    expect(tabFromLink("foryou")).toBe("explore");
    expect(tabFromLink("crews")).toBe("explore");
    expect(tabFromLink("anything")).toBe("explore");
    expect(tabFromLink(undefined)).toBeNull();
  });
  it("More like this addresses: meals, exercises, both kinds of plan, members' workouts", () => {
    for (const key of ["m.berry-oats", "e.abc_1", "p.build-muscle", "n.classic-lean", "w.Ab12Cd34"])
      expect(LIKE_KEY.test(key), key).toBe(true);
    for (const key of ["x.abc", "p.", "p.a b", "plan"]) expect(LIKE_KEY.test(key), key).toBe(false);
    expect(planKey(wp("build-muscle"))).toBe("p.build-muscle");
    expect(planKey(mp("classic-lean"))).toBe("n.classic-lean");
  });
});

describe("the Plans tab", () => {
  const viewer = { meals: true, teen: false, plans: PLANS, workouts: [] };
  it("chips in this order, one per group, groups add up", () => {
    expect(chipsFor("plans", [], viewer).map((c) => c.label)).toEqual([
      "Workout plans",
      "Meal plans",
      "Build muscle",
      "Lose fat",
      "Build glutes",
      "Eat healthier",
      "Just starting",
      "Gym",
      "At home",
    ]);
    expect(toggleChip(["wplans"], "mplans")).toEqual(["mplans"]);
    expect(toggleChip(["wplans"], "g-fat")).toEqual(["wplans", "g-fat"]);
    expect(toggleChip(["wplans", "g-fat"], "g-fat")).toEqual(["wplans"]);
  });
  it("leaves out a chip with nothing behind it", () => {
    // With Meal plans on: no glutes, starting, gym or home plan is a meal plan.
    expect(chipsFor("plans", ["mplans"], viewer).map((c) => c.label)).toEqual([
      "Workout plans",
      "Meal plans",
      "Build muscle",
      "Lose fat",
      "Eat healthier",
    ]);
    // Meal plans switched off: nothing about meals.
    const off = { meals: false, teen: false, plans: PLANS.filter((p) => p.kind === "workout") };
    expect(chipsFor("plans", [], off).map((c) => c.label)).toEqual([
      "Workout plans",
      "Build muscle",
      "Lose fat",
      "Build glutes",
      "Just starting",
      "Gym",
      "At home",
    ]);
  });
  it("workout plans and meal plans take turns, the quiz match first, current plans left out", () => {
    expect(plansInTurn(PLANS).map((p) => p.slug)).toEqual(["w1", "m1", "w2", "m2", "w3", "m3", "w4"]);
    const mine = PLANS.map((p) => (p.slug === "w1" || p.slug === "m1" ? { ...p, mine: true } : p.slug === "w3" ? { ...p, match: true } : p));
    expect(plansInTurn(mine).map((p) => p.slug)).toEqual(["w3", "m2", "w2", "m3", "w4"]);
    const wall = buildWall({ tab: "plans", chips: [], meals: null, exercises: [], plans: mine, seed: "s" });
    expect(wall.map((x) => x.key)).toEqual(["p.w3", "n.m2", "p.w2", "n.m3", "p.w4"]);
    expect(buildWall({ tab: "plans", chips: ["wplans", "gym"], meals: null, exercises: [], plans: PLANS, seed: "s" }).map((x) => x.key)).toEqual(["p.w2"]);
  });
  it("plans that share a photo are kept apart", () => {
    const list = [wp("first-5k"), wp("five-to-ten-k"), wp("a"), wp("b"), wp("c"), wp("home-no-equipment"), wp("core-strong"), wp("d"), wp("e"), wp("f")];
    const out = plansApart(list);
    expect(out).toHaveLength(list.length);
    const at = (slug: string) => out.findIndex((p) => p.slug === slug);
    expect(Math.abs(at("first-5k") - at("five-to-ten-k"))).toBeGreaterThan(3);
    expect(Math.abs(at("home-no-equipment") - at("core-strong"))).toBeGreaterThan(3);
    expect(PLAN_PHOTO["five-to-ten-k"]![1]).not.toBe(PLAN_PHOTO["first-5k"]![1]);
    expect(PLAN_PHOTO["core-strong"]![1]).not.toBe(PLAN_PHOTO["home-no-equipment"]![1]);
  });
  it("tile and swiper wording", () => {
    expect(planTileSub(wp("x"))).toBe("8-week plan");
    expect(planLineParts(wp("x"))).toEqual(["8 weeks", "5 days a week", "40 min"]);
    expect(planLineParts(mp("x", { diet: "Pescatarian" }))).toEqual(["4-week meal plan", "Pescatarian"]);
  });
});

describe("the mix on Explore and Exercises", () => {
  it("mostly meals and exercises, a plan about every 6 tiles, a member's workout about every 10", () => {
    const wall = explore({ plans: Array.from({ length: 30 }, (_, i) => wp(`p${i}`, { photo: [`ph${i}`, 50] })) });
    const first = wall.slice(0, 120);
    const at = (kind: string) => first.flatMap((x, i) => (x.kind === kind ? [i] : []));
    const gaps = (list: number[]) => list.slice(1).map((v, i) => v - list[i]!);
    expect(at("plan").length).toBe(20);
    expect(gaps(at("plan")).every((g) => g === 6)).toBe(true);
    expect(at("workout").length).toBe(12);
    expect(gaps(at("workout")).every((g) => g === 10)).toBe(true);
    expect(first.filter((x) => x.kind === "meal" || x.kind === "exercise").length).toBeGreaterThan(80);
    expect(kinds(first)).not.toMatch(/pp|ww/);
  });
  it("the first 2x2 is a meal, the second a moving exercise; plans and workouts never take a 2x2 while meals and exercises last", () => {
    const wall = explore();
    expect(wall[0]!.kind).toBe("meal");
    const second = wall[6]!;
    expect(second.kind === "exercise" && !!second.ex.img2).toBe(true);
    const cells = mosaicCells(120);
    wall.slice(0, 120).forEach((x, i) => {
      if (cells[i]!.big) expect(["meal", "exercise"]).toContain(x.kind);
    });
  });
  it("when one kind runs out the others continue, and nothing is lost or shown twice", () => {
    const wall = explore({ meals: MEALS.slice(0, 5), exercises: EXERCISES.slice(0, 3) });
    expect(new Set(wall.map((x) => x.key)).size).toBe(wall.length);
    expect(wall.filter((x) => x.kind === "plan")).toHaveLength(PLANS.length);
    expect(wall.filter((x) => x.kind === "workout")).toHaveLength(WORKOUTS.length);
    const noMeals = explore({ meals: null });
    expect(noMeals.some((x) => x.kind === "meal")).toBe(false);
    expect(noMeals.filter((x) => x.kind === "plan")).toHaveLength(PLANS.length);
  });
  it("a chip on Explore only shows what it matches: no plans, no members' workouts", () => {
    expect(new Set(explore({ chips: ["dinner"] }).map((x) => x.kind))).toEqual(new Set(["meal"]));
    expect(new Set(explore({ chips: ["glutes"] }).map((x) => x.kind))).toEqual(new Set(["exercise"]));
  });
  it("without plans or members' workouts (failed, or none) the wall is just meals and exercises", () => {
    const wall = explore({ plans: [], workouts: [] });
    expect(new Set(wall.map((x) => x.kind))).toEqual(new Set(["meal", "exercise"]));
  });
  it("Exercises: a member's workout about every 6 tiles; its chip shows only these", () => {
    const wall = buildWall({ tab: "exercises", chips: [], meals: MEALS, exercises: EXERCISES, workouts: WORKOUTS, plans: PLANS, seed: "s" });
    const at = wall.slice(0, 60).flatMap((x, i) => (x.kind === "workout" ? [i] : []));
    expect(at).toEqual([4, 10, 16, 22, 28, 34, 40, 46, 52, 58]);
    expect(wall.some((x) => x.kind === "plan" || x.kind === "meal")).toBe(false);
    const only = buildWall({ tab: "exercises", chips: ["members"], meals: null, exercises: EXERCISES, workouts: WORKOUTS, seed: "s" });
    expect(only).toHaveLength(20);
    expect(only.every((x) => x.kind === "workout")).toBe(true);
    const viewer = { meals: true, teen: false, workouts: WORKOUTS };
    expect(chipsFor("exercises", [], viewer).slice(0, 2).map((c) => c.label)).toEqual(["Today's workouts", "Members' workouts"]);
    expect(chipsFor("exercises", [], { meals: true, teen: false, workouts: [] }).some((c) => c.id === "members")).toBe(false);
    // With it on, only chips that still leave a workout stay (these are all glutes workouts with dumbbells).
    expect(chipsFor("exercises", ["members"], viewer).map((c) => c.id)).toEqual(["today", "members", "glutes", "dumbbells"]);
  });
});

describe("tiles never jump when plans or members' workouts arrive late", () => {
  it("places are held while they load and filled in place when they arrive", () => {
    const early = explore({ plans: [], workouts: [], pending: { plans: true, workouts: true } });
    expect(early[4]!.kind).toBe("hold");
    expect(early[7]!.kind).toBe("hold");
    expect(early[10]!.kind).toBe("hold");
    const shown = early.slice(0, 36);
    const late = explore({ keep: shown.map((x) => x.key) });
    late.slice(0, 36).forEach((x, i) => {
      if (shown[i]!.kind === "hold") expect(x.kind).toBe((shown[i] as { holds: string }).holds);
      else expect(x.key).toBe(shown[i]!.key);
    });
    expect(new Set(late.map((x) => x.key)).size).toBe(late.length);
  });
  it("if they never come, the held places take the next meal or exercise and nothing else moves", () => {
    const early = explore({ plans: [], workouts: [], pending: { plans: true, workouts: true } });
    const shown = early.slice(0, 36);
    const late = explore({ plans: [], workouts: [], keep: shown.map((x) => x.key) });
    late.slice(0, 36).forEach((x, i) => {
      expect(["meal", "exercise"]).toContain(x.kind);
      if (shown[i]!.kind !== "hold") expect(x.key).toBe(shown[i]!.key);
    });
    expect(new Set(late.map((x) => x.key)).size).toBe(late.length);
  });
  it("tiles on screen keep their order when more members' workouts load, and on the way back", () => {
    const before = explore({ workouts: WORKOUTS.slice(0, 2) });
    const shown = before.slice(0, 72).map((x) => x.key);
    const after = explore({ keep: shown });
    expect(after.slice(0, 72).map((x) => x.key)).toEqual(shown);
    expect(explore({ keep: shown }).map((x) => x.key)).toEqual(after.map((x) => x.key));
  });
  it("a kept meal that is no longer cleared for the member is dropped, never shown", () => {
    const shown = explore().slice(0, 36).map((x) => x.key);
    const gone = MEALS.filter((m) => m.s !== "meal-3" && m.s !== "meal-7");
    const after = explore({ meals: gone, keep: shown });
    expect(after.some((x) => x.key === "m.meal-3" || x.key === "m.meal-7")).toBe(false);
  });
  it("the mosaic has no hole for any number of tiles", () => {
    for (let n = 0; n <= 3 * BLOCK; n++) {
      const cells = mosaicCells(n);
      const taken = new Set<string>();
      for (const c of cells)
        for (let dx = 0; dx < (c.big ? 2 : 1); dx++)
          for (let dy = 0; dy < (c.big ? 2 : 1); dy++) taken.add(`${c.row + dy}:${c.col + dx}`);
      const rows = Math.max(0, ...cells.map((c) => c.row + (c.big ? 1 : 0)));
      for (let r = 1; r < rows; r++) for (let c = 1; c <= 3; c++) expect(taken.has(`${r}:${c}`), `${n} tiles, row ${r}`).toBe(true);
    }
  });
});

describe("members' workouts", () => {
  it("shows the drawings it has, else its cover, else it is left out", () => {
    const base = card(1);
    expect(base.drawings).toHaveLength(4);
    expect(toWallWorkout({ ...base, drawings: ["1.png", "2.png"] })!.drawings).toHaveLength(2);
    expect(toWallWorkout({ ...base, drawings: [], drawing: { src: "one.png", bg: "#fff" } })!.drawings).toEqual(["one.png"]);
    expect(toWallWorkout({ ...base, drawings: [], coverUrl: "https://x/cover.jpg" })!.drawings).toEqual([]);
    expect(toWallWorkout({ ...base, drawings: [], coverUrl: null })).toBeNull();
  });
  it("wording", () => {
    expect(workoutBy({ author: "Maya Lindqvist" })).toBe("by Maya");
    expect(workoutBy({ author: "a member" })).toBe("by a member");
    expect(workoutLineParts({ author: "Maya Lindqvist", exercises: 5, minutes: 40 })).toEqual(["by Maya", "5 exercises", "40 min"]);
    expect(workoutLineParts({ author: "Maya", exercises: 1, minutes: 10 })[1]).toBe("1 exercise");
  });
  it("More like this: same muscles, No gym needed, 30 min or less, only with another result", () => {
    const all = [
      card(1),
      card(2, { muscles: ["chest"], equipmentNames: ["barbell"], minutes: 50 }),
      card(3, { minutes: 25 }),
      card(4, { muscles: ["glutes", "legs"], equipmentNames: ["bodyweight"], minutes: 20 }),
    ];
    const { choices } = workoutChoices(all[0]!, all);
    expect(choices.map((c) => c.label)).toEqual(["Similar", "No gym needed"]);
    expect(choices[0]!.items.map((w) => w.code)).not.toContain(all[1]!.code);
    expect(choices[1]!.items.every((w) => (w.equipmentNames ?? []).every((g) => g === "bodyweight" || g === "dumbbell"))).toBe(true);
    expect(workoutChoices(all[2]!, all).choices.map((c) => c.label)).toEqual(["Similar", "No gym needed", "30 min or less"]);
    expect(workoutChoices(all[1]!, all).choices.map((c) => c.label)).toEqual(["Similar"]);
  });
});

describe("More like this for plans", () => {
  it("stays within the same kind and never offers the member's current plan", () => {
    const all = PLANS.map((p) => (p.slug === "w2" ? { ...p, mine: true } : p));
    const { choices } = planChoices(all[0]!, all, []);
    const similar = choices.find((c) => c.id === "similar")!;
    expect(similar.items[0]!.slug).toBe("w1");
    expect(similar.items.every((p) => p.kind === "workout")).toBe(true);
    expect(similar.items.map((p) => p.slug)).not.toContain("w2");
    expect(planChoices(PLANS[4]!, PLANS, []).choices[0]!.items.every((p) => p.kind === "meal")).toBe(true);
  });
  it("offers its goals, equipment or diet and days a week, and leaves out a choice with nothing else in it", () => {
    const more = [...PLANS, wp("w5", { days: 5 }), wp("w6", { equipment: "Dumbbells", goals: [{ id: "fat", label: "Lose fat" }], days: 3 })];
    expect(planChoices(more[0]!, more, []).choices.map((c) => c.label)).toEqual(["Similar", "Build muscle", "Dumbbells", "5 days a week"]);
    // w2 is the only gym plan: no "Gym" choice. Another 3-day plan and another fat loss plan exist.
    expect(planChoices(more[1]!, more, []).choices.map((c) => c.label)).toEqual(["Similar", "Lose fat", "3 days a week"]);
    expect(planChoices(PLANS[4]!, PLANS, []).choices.map((c) => c.label)).toEqual(["Similar", "Classic"]);
    // The wall's chips become one more choice, and it opens on it.
    const fromChips = planChoices(more[0]!, more, ["wplans", "athome"]);
    expect(fromChips.open).toBe("wall");
    expect(fromChips.choices.find((c) => c.id === "wall")!.label).toBe("Workout plans + at home");
  });
});

describe("meal plan pictures", () => {
  const catalog = [...MEAL_PLAN_CATALOG].sort((a, b) => a.sort_order - b.sort_order);
  const kindOf = new Map(catalog.flatMap((p) => p.recipes.map((r) => [r.slug, r.meal] as const)));
  it("one breakfast, one lunch and two dinners of the plan's own meals, fixed, different from plan to plan", () => {
    const photos = pickPlanPhotos(catalog, () => true);
    expect(pickPlanPhotos(catalog, () => true)).toEqual(photos);
    const seen = new Set<string>();
    for (const plan of catalog) {
      const four = photos[plan.slug]!;
      expect(four.map((s) => kindOf.get(s)), plan.slug).toEqual(["breakfast", "lunch", "dinner", "dinner"]);
      expect(new Set(four).size).toBe(4);
      for (const s of four) {
        expect(plan.recipes.some((r) => r.slug === s), `${plan.slug}: ${s}`).toBe(true);
        expect(seen.has(s), `${s} is used by two plans`).toBe(false);
        seen.add(s);
      }
    }
  });
  it("swaps in another meal of the same plan when one is not cleared, and never uses one that is not", () => {
    const all = pickPlanPhotos(catalog, () => true);
    const banned = new Set(Object.values(all).flat());
    const swapped = pickPlanPhotos(catalog, (slug) => !banned.has(slug));
    for (const plan of catalog) {
      const four = swapped[plan.slug]!;
      expect(four).toHaveLength(4);
      for (const s of four) {
        expect(banned.has(s)).toBe(false);
        expect(plan.recipes.some((r) => r.slug === s)).toBe(true);
      }
    }
    expect(pickPlanPhotos(catalog, () => false)[catalog[0]!.slug]).toEqual([]);
  });
  it("on the server: a member with a peanut and dairy allergy, halal, or dislikes never gets a photo of a meal they may not see", async () => {
    const index = exploreIndex();
    const member = (answers: { allergies?: string[]; restrictions?: string[]; dislikes?: string[] } | null) => ({
      userId: "663d727e-70c8-49e0-8bab-65d4049a900e",
      supabase: {
        rpc: async (name: string) =>
          name === "get_my_app_prefs"
            ? { data: [{ birthday: "1990-01-01" }], error: null }
            : answers
              ? { data: [answers], error: null }
              : { data: null, error: { message: "down" } },
      } as never,
    });
    for (const answers of [
      { allergies: ["Peanuts", "Dairy"], restrictions: [] },
      { allergies: [], restrictions: ["Halal"] },
      { allergies: ["Gluten", "Eggs"], restrictions: ["Kosher"], dislikes: ["Salmon", "Mushrooms"] },
    ]) {
      const res = await loadExplorePlanPhotos(member(answers));
      expect(res.ok).toBe(true);
      if (!res.ok) continue;
      const avoid = [...answers.allergies, ...answers.restrictions];
      let total = 0;
      for (const slug of Object.values(res.photos).flat()) {
        total += 1;
        const x = index.get(slug)!;
        for (const a of avoid) expect(x.labels.contains, `${slug} / ${a}`).not.toContain(a);
        for (const d of answers.dislikes ?? []) expect(x.foods, `${slug} / ${d}`).not.toContain(d);
      }
      expect(total).toBeGreaterThan(0);
    }
    // Their answers cannot be read: no photos at all, never a guess.
    expect(await loadExplorePlanPhotos(member(null))).toEqual({ ok: false });
  });
  it("is kept per member and thrown away with the meals when answers change", () => {
    expect(explorePlanPhotosKey("u1").slice(0, 1)).toEqual([...EXPLORE_PLAN_PHOTOS_KEY]);
    expect(explorePlanPhotosKey("u1")).not.toEqual(explorePlanPhotosKey("u2"));
    const source = readFileSync(join(root, "src/lib/explore/explore-cache.ts"), "utf8");
    expect(source).toMatch(/for \(const queryKey of \[EXPLORE_MEALS_KEY, EXPLORE_RECIPE_KEY, EXPLORE_PLAN_PHOTOS_KEY\]\)/);
  });
});

describe("recipes in search", () => {
  const list: WallMeal[] = [
    { s: "salmon-rice", n: "Salmon and rice bowl", t: "d", m: 25, k: 500, p: 38, i: "Salmon", f: "", c: "a" },
    { s: "gf-bagel", n: "Gluten-free bagel with turkey", t: "b", m: 5, k: 300, p: 27, i: "Turkey", f: "", c: "a" },
    { s: "tofu-bowl", n: "Tofu bowl", t: "l", m: 15, k: 400, p: 31, i: "Tofu", f: "vV", c: "a" },
    { s: "eggplant", n: "Eggplant bake", t: "d", m: 40, k: 400, p: 12, i: null, f: "v", c: "a" },
    { s: "chicken-salmon", n: "Chicken with smoked salmon", t: "l", m: 10, k: 450, p: 40, i: "Chicken", f: "", c: "a" },
  ];
  const find = (q: string) => searchWallMeals(list, q).map((m) => m.s);
  it("finds by name, main ingredient, meal type and what the meal is", () => {
    expect(find("salmon")).toEqual(["salmon-rice", "chicken-salmon"]);
    expect(find("Chicken")).toEqual(["chicken-salmon"]);
    expect(find("vegan")).toEqual(["tofu-bowl"]);
    expect(find("vegetarian")).toEqual(["tofu-bowl", "eggplant"]);
    expect(find("breakfast")).toEqual(["gf-bagel"]);
    expect(find("salmon dinner")).toEqual(["salmon-rice"]);
    expect(find("bowls")).toEqual([]);
    expect(find("bowl")).toEqual(["salmon-rice", "tofu-bowl"]);
  });
  it("whole words only: glute does not find gluten-free, egg does not find eggplant, a goal finds no recipe", () => {
    expect(find("glute")).toEqual([]);
    expect(find("egg")).toEqual([]);
    expect(find("lose fat")).toEqual([]);
    expect(find("")).toEqual([]);
  });
  it("only ever returns meals from the list it was given (the one the server filtered), and no high protein search under 18", () => {
    expect(searchWallMeals([], "salmon")).toEqual([]);
    expect(find("high protein")).toEqual(["salmon-rice", "tofu-bowl", "chicken-salmon"]);
    const teen = list.map(({ k: _k, p: _p, ...rest }) => rest);
    expect(searchWallMeals(teen, "high protein")).toEqual([]);
  });
});
