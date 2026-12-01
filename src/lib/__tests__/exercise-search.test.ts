import { describe, expect, it } from "vitest";
import { didYouMean } from "../discover-page";
import { angleCard, angleCardGroup, coveragePill, roundOut, searchExercises, SEARCH_VOCABULARY, understandQuery, workoutMuscleLine, type SearchExercise } from "../exercise-search";
import { rankSearchWorkouts } from "../search-workouts";
import type { DiscoverCard } from "../discover-workouts";

const u = understandQuery;
const ex = (id: string, name: string, focus: string | null, equipment = "dumbbell", primary: string[] = [], difficulty = "beginner"): SearchExercise => ({ id, name, focus, equipment, primary, difficulty, imageStart: "/x.webp" });

describe("understandQuery", () => {
  it.each([
    ["abs", ["core"]], ["six pack", ["core"]], ["stomach", ["core"]], ["booty", ["glutes"]], ["butt", ["glutes"]],
    ["bum", ["glutes"]], ["glute", ["glutes"]], ["pecs", ["chest"]], ["delts", ["shoulders"]], ["shoulder", ["shoulders"]],
    ["traps", ["traps"]], ["trap", ["traps"]], ["arms", ["biceps", "triceps"]], ["legs", ["legs"]],
    ["lower body", ["glutes", "legs"]], ["push", ["chest", "shoulders", "triceps"]], ["pull", ["back", "traps", "biceps"]],
  ])("%s → groups %j", (q, groups) => {
    expect(u(q).groups).toEqual(groups);
    expect(u(q).angle).toBeNull();
  });
  it.each([
    ["lats", "back_width"], ["upper chest", "chest_upper"], ["side delts", "delts_side"], ["lateral delts", "delts_side"],
    ["rear delts", "delts_rear"], ["front delts", "delts_front"], ["quads", "legs_quads"], ["quad", "legs_quads"],
    ["hamstrings", "legs_hamstrings"], ["hammies", "legs_hamstrings"], ["calves", "legs_calves"], ["inner thigh", "legs_inner"],
    ["adductors", "legs_inner"], ["obliques", "core_obliques"], ["lower abs", "core_lower"],
  ])("%s → angle %s", (q, angle) => {
    expect(u(q).angle?.key).toBe(angle);
  });
  it("keeps the angle's own group", () => {
    expect(u("upper chest").groups).toEqual(["chest"]);
  });
  it("reads equipment and keeps the other words", () => {
    expect(u("dumbbell glutes")).toMatchObject({ groups: ["glutes"], equipment: ["dumbbell"], words: [] });
    expect(u("no equipment core").equipment).toEqual(["bodyweight"]);
    expect(u("cable fly").equipment).toEqual(["cable"]);
    expect(u("cable fly").words).toEqual(["fly"]);
    expect(u("home").equipment).toEqual(expect.arrayContaining(["bodyweight", "band"]));
    expect(u("crunch")).toMatchObject({ groups: [], angle: null, equipment: null, words: ["crunch"] });
  });
  it("suggests the new muscle words for typos", () => {
    expect(didYouMean("hamstrngs", SEARCH_VOCABULARY)).toBe("hamstrings");
    expect(didYouMean("oblqiues", SEARCH_VOCABULARY)).toBe("obliques");
  });
});

describe("angle card", () => {
  const lib = [
    ex("hip-thrust", "Barbell Hip Thrust", "glutes_thrust", "barbell", ["glutes"]),
    ex("glute-bridge", "Glute Bridge", "glutes_thrust", "bodyweight", ["glutes"]),
    ex("db-thrust", "Dumbbell Hip Thrust", "glutes_thrust", "dumbbell", ["glutes"]),
    ex("clam", "Clamshells", "glutes_side", "bodyweight", ["glutes"]),
    ex("rdl", "Romanian Deadlift", "glutes_hinge", "barbell", ["hamstrings", "glutes"], "intermediate"),
    ex("squat", "Bodyweight Squat", "legs_quads", "bodyweight", ["quads", "glutes"]),
  ];
  it("shows only for one muscle group without a specific angle", () => {
    expect(angleCardGroup(u("glutes"))).toBe("glutes");
    expect(angleCardGroup(u("side delts"))).toBeNull();
    expect(angleCardGroup(u("arms"))).toBeNull();
    expect(angleCardGroup(u("crunch"))).toBeNull();
  });
  it("lists angles in order with bodyweight/dumbbell staples first, max 2 each", () => {
    const card = angleCard(lib, "glutes", null);
    expect(card.map((b) => b.angle.key)).toEqual(["glutes_thrust", "glutes_side", "glutes_hinge"]);
    expect(card[0]!.exercises.map((e) => e.id)).toEqual(["glute-bridge", "db-thrust"]);
  });
  it("skips angles with nothing for the equipment", () => {
    expect(angleCard(lib, "glutes", ["bodyweight"]).map((b) => b.angle.key)).toEqual(["glutes_thrust", "glutes_side"]);
  });
  it("search lists muscle matches by angle order and name matches first", () => {
    expect(searchExercises(lib, "glutes").map((e) => e.id).slice(0, 3)).toEqual(["glute-bridge", "db-thrust", "hip-thrust"]);
    expect(searchExercises(lib, "bridge").map((e) => e.id)).toEqual(["glute-bridge"]);
    expect(searchExercises(lib, "bodyweight glutes").every((e) => e.equipment === "bodyweight")).toBe(true);
  });
  it("round out picks one per other angle, same equipment first", () => {
    const picks = roundOut(lib, lib[0]!);
    expect(picks.map((p) => [p.angle.key, p.exercise.id])).toEqual([["glutes_side", "clam"], ["glutes_hinge", "rdl"]]);
  });
});

describe("coverage pill", () => {
  it("is green when every angle is covered", () => {
    expect(coveragePill("glutes", ["glutes_thrust", "glutes_side", "glutes_hinge"])).toEqual({ tone: "green", dots: [true, true, true], text: "Hits all 3 angles" });
  });
  it("names one angle with only", () => {
    expect(coveragePill("glutes", ["glutes_thrust"])).toEqual({ tone: "amber", dots: [true, false, false], text: "Thrust & bridge only" });
  });
  it("joins several angles with +", () => {
    expect(coveragePill("glutes", ["glutes_side", "glutes_thrust"])?.text).toBe("Thrust & bridge + Side");
  });
  it("is absent when no angle is covered", () => {
    expect(coveragePill("glutes", [])).toBeNull();
  });
});

describe("search workouts", () => {
  const card = (code: string, tags: DiscoverCard["tags"], name = code): DiscoverCard => ({ code, name, pactara: true, author: "Pactara", coverUrl: null, drawing: null, exercises: tags!.length, minutes: 30, equipment: "home", muscles: [], exerciseNames: [], saves: 0, savesWeek: 0, didIt: 0, createdAt: "2026-01-01", myCopyId: null, myCopyEdited: false, tags });
  const glute = { focus: "glutes_thrust", primary: ["glutes"] };
  const side = { focus: "glutes_side", primary: ["glutes"] };
  const chest = { focus: "chest_middle", primary: ["chest"] };
  it("ranks by share of the workout that works the muscle and adds the pill", () => {
    const all = [card("half", [glute, chest]), card("full", [glute, side]), card("none", [chest])];
    const out = rankSearchWorkouts(all, [], u("glutes"));
    expect(out.map((w) => w.code)).toEqual(["full", "half"]);
    expect(out[0]!.coverage?.text).toBe("Thrust & bridge + Side");
  });
  it("muscle line names the top two muscles", () => {
    expect(workoutMuscleLine([{ focus: null, primary: ["glutes", "hamstrings"] }, { focus: null, primary: ["glutes"] }, { focus: null, primary: ["hamstrings"] }])).toBe("Glutes, Hamstrings");
  });
});
