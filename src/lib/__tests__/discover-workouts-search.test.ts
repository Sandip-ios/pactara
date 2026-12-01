import { describe, expect, it } from "vitest";
import { filterCards, musclesOf, pageOf, queryMuscle, searchWorkoutCards, sortCards, type DiscoverCard, type DiscoverQuery } from "../discover-workouts";
import { understandQuery } from "../exercise-search";
import { rankSearchWorkouts } from "../search-workouts";

const card = (code: string, primary: string[], part: string | null, overrides: Partial<DiscoverCard> = {}): DiscoverCard => ({
  code, name: `Session ${code}`, pactara: true, author: "Pactara", coverUrl: null, drawing: null,
  exercises: 1, minutes: 15, equipment: "home", muscles: musclesOf(primary), exerciseNames: ["Movement"],
  saves: 0, savesWeek: 0, didIt: 0, createdAt: "2026-12-01", myCopyId: null, myCopyEdited: false,
  tags: [{ primary, parts: part ? [part] : [] }], ...overrides,
});
const cards = [
  ...Array.from({ length: 21 }, (_, i) => card(`core-${i}`, ["abs"], "core_rectus")),
  card("curl", ["biceps"], "biceps_short"),
  card("bridge", ["glutes"], "glutes_max"),
  card("row", ["back"], "back_lats"),
  card("squat", ["quads"], "quads_lateralis", { name: "Morning strength", exerciseNames: ["Squat"] }),
];
const query = (q: string, overrides: Partial<DiscoverQuery> = {}): DiscoverQuery => ({
  q, muscle: queryMuscle(q), equipment: null, time: null, sort: null, ...overrides,
});

describe("See all shares the Search Workouts matching", () => {
  it.each([
    ["abs", 21], ["biceps", 1], ["glutes", 1], ["lats", 1], ["Morning strength", 1],
  ])("%s has the same concrete count and order in Search and See all", (text, count) => {
    // Name candidates from the original section; muscle candidates come from its ranker.
    const words = text.toLowerCase().split(/\s+/);
    const names = sortCards(cards.filter(c => words.every(w =>
      (c.name + " " + c.exerciseNames.join(" ")).toLowerCase().includes(w))), "saved");
    const section = rankSearchWorkouts(cards, names, understandQuery(text));
    const list = filterCards(cards, query(text));
    expect(section).toHaveLength(count);
    expect(list).toHaveLength(count);
    expect(list.map(c => c.code)).toEqual(section.map(c => c.code));
    expect(searchWorkoutCards(cards, text).map(c => c.code)).toEqual(section.map(c => c.code));
  });
  it("abs uses exercise muscle tags, including across the 20-card page boundary", () => {
    const list = filterCards(cards, query("Abs"));
    expect(list).toHaveLength(21);
    expect(list.every(c => c.muscles.includes("core"))).toBe(true);
    expect(pageOf(list, 0).items).toHaveLength(20);
    expect(pageOf(list, 20).items).toHaveLength(1);
  });
  it("keeps ranking by muscle share unless an explicit sort is selected", () => {
    const full = card("full", ["abs"], "core_rectus", { saves: 1, createdAt: "2026-11-01" });
    const half = card("half", ["abs", "chest"], null, { exercises: 2, saves: 50, tags: [
      { primary: ["abs"], parts: ["core_rectus"] }, { primary: ["chest"], parts: ["chest_middle"] },
    ] });
    expect(filterCards([half, full], query("abs")).map(c => c.code)).toEqual(["full", "half"]);
    for (const sort of ["saved", "newest"] as const)
      expect(filterCards([half, full], query("abs", { sort })).map(c => c.code)).toEqual(["half", "full"]);
  });
  it("matches only the requested part, plus literal name and exercise-name matches", () => {
    const list = [card("wide", ["back"], "back_lats"), card("lower", ["back"], "back_lower"),
      card("literal", ["back"], "back_lower", { name: "Lats builder" }),
      card("exercise", ["back"], "back_lower", { exerciseNames: ["Lats stretch"] })];
    expect(filterCards(list, query("lats")).map(c => c.code)).toEqual(["wide", "literal", "exercise"]);
  });
  it("applies muscle, equipment and time filters after search", () => {
    const list = [card("gym", ["abs"], "core_rectus", { equipment: "gym", minutes: 30 }), cards[0]];
    expect(filterCards(list, query("abs", { equipment: "gym", time: "20-40" })).map(c => c.code)).toEqual(["gym"]);
    expect(filterCards(cards, query("abs", { muscle: "arms" }))).toEqual([]);
  });
  it("keeps today's literal word matching for non-muscle queries", () => {
    expect(filterCards(cards, query("squat")).map(c => c.code)).toEqual(["squat"]);
    expect(filterCards(cards, query("missing workout"))).toEqual([]);
    expect(filterCards(cards, query("", { muscle: "all" }))).toHaveLength(25);
  });
});

describe("query muscle selection", () => {
  it.each([
    ["abs", "core"], ["obliques", "core"], ["biceps", "arms"], ["triceps", "arms"],
    ["lats", "back"], ["traps", "back"], ["quads", "legs"], ["hamstrings", "legs"],
    ["glutes", "glutes"], ["arms", "arms"], ["biceps triceps", "arms"],
    ["upper body", "all"], ["lower body", "all"], ["Morning strength", "all"], ["", "all"],
  ])("%s selects %s only when all understood muscles share a chip", (text, muscle) => {
    expect(queryMuscle(text)).toBe(muscle);
  });
  it("respects All and another explicit chip, including after reload", () => {
    expect(queryMuscle("abs", "all")).toBe("all");
    expect(queryMuscle("abs", "back")).toBe("back");
    expect(queryMuscle("abs", "core")).toBe("core");
    expect(queryMuscle("", undefined)).toBe("all");
  });
});