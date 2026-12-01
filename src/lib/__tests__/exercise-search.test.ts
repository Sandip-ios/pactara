import { describe, expect, it } from "vitest";
import { didYouMean } from "../discover-page";
import { alsoIn, searchExercises, searchLayout, SEARCH_VOCABULARY, trainsTags, understandQuery, workoutMuscleLine, type SearchExercise } from "../exercise-search";
import { rankSearchWorkouts } from "../search-workouts";
import { musclesOfExercise, PARTS, partsOf } from "../muscle-parts";
import type { DiscoverCard } from "../discover-workouts";

const u = understandQuery;
const ex = (id: string, name: string, parts: string[], equipment = "dumbbell", primary: string[] = [], difficulty = "beginner"): SearchExercise => ({ id, name, parts, equipment, primary, difficulty, imageStart: "/x.webp" });

describe("muscle parts", () => {
  it("lists the parts per muscle in order", () => {
    expect(partsOf("biceps").map((p) => p.label)).toEqual(["Long head", "Short head", "Brachialis", "Brachioradialis"]);
    expect(partsOf("back").map((p) => p.key)).toEqual(["back_lats", "back_upper", "traps_upper", "traps_lower", "back_lower"]);
    expect(partsOf("adductors").map((p) => p.key)).toEqual(["adductors"]);
    expect(partsOf("triceps")).toHaveLength(2);
    expect(PARTS).toHaveLength(33);
  });
  it("carries the notes for parts without a tab", () => {
    expect(PARTS.find((p) => p.key === "triceps_lateral")?.note).toMatch(/medial head/);
    expect(PARTS.find((p) => p.key === "quads_lateralis")?.note).toMatch(/intermedius/);
    expect(PARTS.find((p) => p.key === "glutes_medius")?.note).toMatch(/minimus/);
  });
  it("an exercise's muscles come from its parts, else its primary muscles", () => {
    expect(musclesOfExercise({ parts: ["back_lower", "traps_upper", "hamstrings_hinge", "glutes_max"], primary: ["back"] })).toEqual(["back", "hamstrings", "glutes"]);
    expect(musclesOfExercise({ parts: [], primary: ["traps", "abs"] })).toEqual(["back", "core"]);
  });
  it("TRAINS tags name the muscle and part", () => {
    expect(trainsTags({ parts: ["biceps_brachialis", "biceps_brachioradialis"], primary: [] })).toEqual(["Biceps · Brachialis", "Biceps · Brachioradialis"]);
    expect(trainsTags({ parts: ["adductors"], primary: [] })).toEqual(["Adductors"]);
    expect(trainsTags({ parts: [], primary: ["abs"] })).toEqual(["Core"]);
  });
});

describe("understandQuery", () => {
  it.each([
    ["abs", ["core"]], ["six pack", ["core"]], ["booty", ["glutes"]], ["pecs", ["chest"]], ["delts", ["shoulders"]],
    ["traps", ["back"]], ["forearms", ["forearms"]], ["adductors", ["adductors"]], ["quads", ["quads"]], ["vastus", ["quads"]],
    ["hamstrings", ["hamstrings"]], ["calves", ["calves"]],
    ["arms", ["biceps", "triceps", "forearms"]], ["legs", ["quads", "hamstrings", "glutes", "calves", "adductors"]],
    ["upper body", ["chest", "back", "shoulders", "biceps", "triceps"]],
  ])("%s → muscles %j", (q, groups) => {
    expect(u(q).groups).toEqual(groups);
    expect(u(q).part).toBeNull();
  });
  it.each([
    ["lats", "back_lats"], ["upper chest", "chest_upper"], ["side delts", "delts_side"], ["rear delt", "delts_rear"],
    ["brachioradialis", "biceps_brachioradialis"], ["brachialis", "biceps_brachialis"], ["rectus femoris", "quads_rectus"],
    ["vastus medialis", "quads_medialis"], ["grip", "forearms_grip"], ["transverse", "core_transverse"],
    ["transverse abdominis", "core_transverse"], ["obliques", "core_obliques"], ["inner thighs", "adductors"],
    ["soleus", "calves_soleus"], ["gluteus medius", "glutes_medius"], ["lower traps", "traps_lower"],
  ])("%s → part %s", (q, part) => {
    expect(u(q).part?.key).toBe(part);
  });
  it("keeps the part's own muscle and the broad word", () => {
    expect(u("brachioradialis").groups).toEqual(["biceps"]);
    expect(u("legs").broad).toBe("legs");
    expect(u("biceps").broad).toBeNull();
  });
  it("reads equipment and keeps the other words", () => {
    expect(u("dumbbell glutes")).toMatchObject({ groups: ["glutes"], equipment: ["dumbbell"], words: [] });
    expect(u("cable fly")).toMatchObject({ equipment: ["cable"], words: ["fly"] });
    expect(u("lat pulldown")).toMatchObject({ words: ["pulldown"] });
    expect(u("crunch")).toMatchObject({ groups: [], part: null, equipment: null, words: ["crunch"] });
  });
  it("suggests the new muscle words for typos", () => {
    expect(didYouMean("brachioradilis", SEARCH_VOCABULARY)).toBe("brachioradialis");
    expect(didYouMean("adducters", SEARCH_VOCABULARY)).toBe("adductors");
  });
});

const lib = [
  ex("incline-db-curl", "Incline Dumbbell Curl", ["biceps_long"]),
  ex("preacher-curl", "Preacher Curl", ["biceps_short"], "barbell"),
  ex("hammer-curl", "Hammer Curl", ["biceps_brachialis", "biceps_brachioradialis"]),
  ex("reverse-curl", "Reverse Curl", ["biceps_brachialis", "biceps_brachioradialis", "forearms_extensors"], "barbell"),
  ex("barbell-curl", "Barbell Curl", ["biceps_long", "biceps_short"], "barbell"),
  ex("squat", "Bodyweight Squat", ["glutes_max", "quads_lateralis"], "bodyweight"),
  ex("leg-curl", "Leg Curl", ["hamstrings_curl"], "machine"),
  ex("stretch", "Biceps Wall Stretch", [], "bodyweight", ["biceps"]),
];

describe("search layout", () => {
  it("muscle searches and sections require matching parts, not primary muscles or names", () => {
    const excluded = [
      ex("running", "Running", [], "bodyweight", ["quads"]),
      ex("walking", "Walking", [], "bodyweight", ["quads"]),
      ex("wall-sit", "Wall Sit", [], "bodyweight", ["quads"]),
      ex("inchworm", "Inchworm", [], "bodyweight", ["hamstrings"]),
      ex("heel-flicks", "Heel Flicks", [], "bodyweight", ["hamstrings"]),
      ex("head-to-knee", "Head-to-Knee Pose", [], "bodyweight", ["hamstrings"]),
      ex("name-match", "Quads Stretch", [], "bodyweight", ["quads"]),
      { ...ex("wrong-cardio", "Legs Cardio", ["quads_rectus"]), category: "cardio" },
      { ...ex("wrong-stretch", "Hamstrings Stretch", ["hamstrings_hinge"]), category: "stretching" },
    ];
    const tagged = ex("extension", "Leg Extension", ["quads_rectus"]);
    for (const query of ["legs", "quads", "rectus femoris"]) {
      expect(searchExercises([...excluded, tagged], query).map((e) => e.id)).toEqual(["extension"]);
      const layout = searchLayout([...excluded, tagged], u(query));
      if (layout.kind !== "tabs") throw new Error("Expected tagged section");
      expect(layout.tabs.flatMap((t) => t.exercises.map((e) => e.id))).toEqual(["extension"]);
    }
    expect(searchExercises(excluded, "walking").map((e) => e.id)).toEqual(["walking"]);
  });
  it("single-part exercises lead every section and tab while preserving each group's order", () => {
    const rows = [
      ex("db", "Dumbbell Bicep Curl", ["biceps_long", "biceps_short"]),
      ex("spider", "Spider Curl", ["biceps_short"]),
      ex("preacher", "Preacher Curl", ["biceps_short"], "barbell"),
      ex("barbell", "Barbell Curl", ["biceps_long", "biceps_short"], "barbell"),
    ];
    for (const query of ["biceps", "short head", "arms"]) {
      const layout = searchLayout(searchExercises(rows, query), u(query));
      if (layout.kind !== "tabs") throw new Error("Expected tabs");
      const section = layout.tabs.find((t) => t.key === (query === "arms" ? "biceps" : "biceps_short"));
      expect(section?.exercises.map((e) => e.id)).toEqual(["spider", "preacher", "db", "barbell"]);
    }
  });
  it("one muscle gives All + one tab per part with exercises", () => {
    const l = searchLayout(searchExercises(lib, "biceps"), u("biceps"));
    expect(l.kind).toBe("tabs");
    if (l.kind !== "tabs") return;
    expect(l.by).toBe("part");
    expect(l.tabs.map((t) => t.label)).toEqual(["Long head", "Short head", "Brachialis", "Brachioradialis"]);
    expect(l.intro).toEqual({ bold: "Your biceps have 4 parts.", rest: " Pick one exercise from each for complete arms." });
    expect(l.tabs[2]!.exercises.map((e) => e.id)).toEqual(["hammer-curl", "reverse-curl"]);
    expect(l.initial).toBe("all");
  });
  it("a multi-part exercise sits in each part and names the others", () => {
    const l = searchLayout(searchExercises(lib, "biceps"), u("biceps"));
    if (l.kind !== "tabs") throw new Error("tabs");
    const hammer = lib[2]!;
    expect(alsoIn(l.tabs, hammer, "biceps_brachialis")).toEqual(["Brachioradialis"]);
    expect(alsoIn(l.tabs, hammer, "biceps_brachioradialis")).toEqual(["Brachialis"]);
    expect(alsoIn(l.tabs, lib[0]!, "biceps_long")).toEqual([]);
  });
  it("a part query opens on that part's tab", () => {
    const l = searchLayout(searchExercises(lib, "brachioradialis"), u("brachioradialis"));
    expect(l.kind === "tabs" && l.initial).toBe("biceps_brachioradialis");
  });
  it("a broad query gives one tab per muscle", () => {
    const l = searchLayout(searchExercises(lib, "legs"), u("legs"));
    if (l.kind !== "tabs") throw new Error("tabs");
    expect(l.by).toBe("muscle");
    expect(l.tabs.map((t) => t.label)).toEqual(["Quads", "Hamstrings", "Glutes"]);
    expect(l.intro.bold).toBe("Your legs have 3 muscles.");
  });
  it("name searches stay plain sections", () => {
    expect(searchLayout(searchExercises(lib, "hammer curl"), u("hammer curl")).kind).toBe("plain");
    expect(searchLayout(searchExercises(lib, "lat pulldown"), u("lat pulldown")).kind).toBe("plain");
  });
  it("search lists name matches first and narrows by equipment", () => {
    expect(searchExercises(lib, "curl").map((e) => e.id)).toContain("leg-curl");
    expect(searchExercises(lib, "barbell biceps").every((e) => e.equipment === "barbell")).toBe(true);
    expect(searchExercises(lib, "brachialis").map((e) => e.id)).toEqual(["hammer-curl", "reverse-curl"]);
  });
});

describe("search workouts", () => {
  const card = (code: string, tags: DiscoverCard["tags"], name = code): DiscoverCard => ({ code, name, pactara: true, author: "Pactara", coverUrl: null, drawing: null, exercises: tags!.length, minutes: 30, equipment: "home", muscles: [], exerciseNames: [], saves: 0, savesWeek: 0, didIt: 0, createdAt: "2026-01-01", myCopyId: null, myCopyEdited: false, tags });
  const long = { parts: ["biceps_long"], primary: ["biceps"] };
  const hammer = { parts: ["biceps_brachialis", "biceps_brachioradialis"], primary: ["biceps"] };
  const chest = { parts: ["chest_middle"], primary: ["chest"] };
  it("ranks by share of the workout that works the muscle, no coverage pill", () => {
    const all = [card("half", [long, chest]), card("full", [long, hammer]), card("none", [chest])];
    const out = rankSearchWorkouts(all, [], u("biceps"));
    expect(out.map((w) => w.code)).toEqual(["full", "half"]);
    expect("coverage" in out[0]!).toBe(false);
  });
  it("matches a part query only on that part", () => {
    const out = rankSearchWorkouts([card("a", [long]), card("b", [hammer])], [], u("brachioradialis"));
    expect(out.map((w) => w.code)).toEqual(["b"]);
  });
  it("muscle line names the top two muscles from the parts", () => {
    expect(workoutMuscleLine([long, hammer, chest, { parts: ["triceps_long"], primary: ["triceps"] }, { parts: ["triceps_lateral"], primary: [] }])).toBe("Biceps, Triceps");
  });
});
