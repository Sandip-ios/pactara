import { describe, expect, it } from "vitest";
import {
  EXERCISE_COUNT,
  allowedEquipment,
  alsoWorksLine,
  buildMatches,
  candidatesFor,
  compoundFirst,
  isCompound,
  isMatchWarmup,
  doseFor,
  FOCUSES,
  focusPhrase,
  focusTitle,
  isFocusKey,
  pickerFocus,
  gymEquipmentScore,
  levelAllows,
  matchSwapOptions,
  overlap,
  partsForFocus,
  repeatPill,
  swapInWorkout,
  timeNote,
  toggleFocus,
  workoutName,
  type FocusKey,
  type MatchExercise,
} from "@/lib/workout-match";
import { PARTS } from "@/lib/muscle-parts";
import { gridLayout } from "@/lib/workout-match-grid";
import { replaySkipped, swipe, undo, matchesOf, skippedOf, type DeckState } from "@/lib/match-deck-state";
import { exercisePopularity, exercisePopularityScore } from "@/lib/exercise-popularity";

let n = 0;
const ex = (parts: string[], o: Partial<MatchExercise> = {}): MatchExercise => ({
  id: o.id ?? `ex${++n}`,
  name: o.name ?? `Move ${n}`,
  equipment: o.equipment ?? "dumbbell",
  category: o.category ?? "strength",
  logType: o.logType ?? "reps",
  difficulty: o.difficulty ?? "beginner",
  variationGroup: o.variationGroup ?? null,
  parts,
  custom: o.custom ?? false,
  imageStart: null,
  imagePeak: null,
  imageBg: null,
});

const BACK_BIS = ["back_lats", "back_upper", "traps_upper", "traps_lower", "back_lower", "biceps_long", "biceps_short", "biceps_brachialis", "biceps_brachioradialis"];
function backLibrary(): MatchExercise[] {
  const out: MatchExercise[] = [];
  // Two-part compound moves and single-part isolations, plenty of each.
  for (let i = 0; i < 6; i++) out.push(ex(["back_lats", "biceps_long"], { name: `Row ${i}` }));
  for (let i = 0; i < 6; i++) out.push(ex(["back_upper", "traps_upper"], { name: `Rear row ${i}` }));
  for (let i = 0; i < 6; i++) out.push(ex(["traps_lower", "biceps_short", "back_lower"], { name: `Y pull ${i}` }));
  for (let i = 0; i < 6; i++) out.push(ex(["biceps_brachialis", "biceps_brachioradialis"], { name: `Hammer curl ${i}`, variationGroup: "bicep-curl" }));
  for (let i = 0; i < 6; i++) out.push(ex(["biceps_long", "biceps_short"], { name: `Curl ${i}`, variationGroup: "bicep-curl" }));
  for (let i = 0; i < 6; i++) out.push(ex(["delts_rear"], { name: `Rear delt ${i}` }));
  for (let i = 0; i < 6; i++) out.push(ex(["triceps_long"], { name: `Overhead extension ${i}` }));
  for (let i = 0; i < 6; i++) out.push(ex(["triceps_lateral"], { name: `Pushdown ${i}` }));
  out.push(ex(["back_lats"], { category: "cardio", name: "Rowing machine" }));
  out.push(ex(["back_lats"], { category: "stretching", name: "Lat stretch" }));
  out.push(ex(["back_lats", "biceps_long"], { equipment: "barbell", name: "Barbell row" }));
  out.push(ex(["back_lats", "biceps_long"], { difficulty: "advanced", name: "Muscle-up" }));
  out.push(ex(["quads_rectus"], { name: "Squat" }));
  return out;
}
const base = { focus: ["back_bis" as const], equipment: ["dumbbells" as const], level: "beginner" as const, goal: "muscle" as const, minutes: 45 as const, history: [], today: "2026-12-02" };

describe("focus map", () => {
  const all = (...muscles: string[]) => PARTS.filter((p) => muscles.includes(p.muscle)).map((p) => p.key).sort();
  const of = (k: Parameters<typeof partsForFocus>[0][number]) => [...partsForFocus([k])].sort();
  it("each focus covers every part of each muscle it names", () => {
    expect(of("push")).toEqual(all("chest", "shoulders", "triceps"));
    expect(of("pull")).toEqual([...all("back", "biceps"), "delts_rear"].sort());
    expect(of("legs")).toEqual(all("quads", "hamstrings", "glutes", "calves"));
    expect(of("back_bis")).toEqual(all("back", "biceps"));
    expect(of("back_bis")).toHaveLength(9);
    expect(of("chest_tris")).toEqual(all("chest", "triceps"));
    expect(of("glutes")).toEqual(all("glutes"));
    expect(of("arms")).toEqual(all("biceps", "triceps"));
    expect(of("shoulders")).toEqual(all("shoulders"));
    expect(of("core")).toEqual(all("core"));
  });
  it("full body has no core", () => {
    expect(partsForFocus(["full"]).some((p) => p.startsWith("core_"))).toBe(false);
  });
});

describe("setup rules", () => {
  it("shows exactly the 12 picker cards in order, without the retired pairs", () => {
    expect(FOCUSES.map((f) => f.title)).toEqual(["Push", "Pull", "Legs", "Full body", "Chest", "Back", "Shoulders", "Arms", "Biceps", "Triceps", "Glutes", "Core"]);
    const card = (k: string) => FOCUSES.find((f) => f.key === k);
    expect(card("chest")).toMatchObject({ subtitle: "Upper · middle · lower", phrase: "chest", parts: ["chest_upper", "chest_middle", "chest_lower"] });
    expect(card("back")).toMatchObject({ subtitle: "Lats · upper back · traps", phrase: "back", parts: ["back_lats", "back_upper", "traps_upper", "traps_lower", "back_lower"] });
    expect(card("biceps")).toMatchObject({ subtitle: "Long · short · brachialis", phrase: "biceps", parts: ["biceps_long", "biceps_short", "biceps_brachialis", "biceps_brachioradialis"] });
    expect(card("triceps")).toMatchObject({ subtitle: "Long · lateral head", phrase: "triceps", parts: ["triceps_long", "triceps_lateral"] });
  });
  it("has no pick limit: a tap only adds or removes", () => {
    expect(toggleFocus(["push", "core"], "legs")).toEqual(["push", "core", "legs"]);
    expect(toggleFocus(["push", "core", "legs"], "core")).toEqual(["push", "legs"]);
    expect(toggleFocus(["push"], "push")).toEqual([]);
    expect(FOCUSES.reduce<FocusKey[]>((p, f) => toggleFocus(p, f.key), [])).toHaveLength(12);
  });
  it("names any number of picks", () => {
    expect(focusTitle(["back"])).toBe("Back");
    expect(focusTitle(["back", "biceps"])).toBe("Back & Biceps");
    expect(focusTitle(["chest", "shoulders", "triceps"])).toBe("Chest, Shoulders & Triceps");
    expect(focusPhrase(["chest"])).toBe("chest");
    expect(focusPhrase(["back", "biceps"])).toBe("back and biceps");
    expect(focusPhrase(["chest", "shoulders", "triceps"])).toBe("chest, shoulders and triceps");
    expect(workoutName(focusTitle(["back", "biceps"]), "muscle", undefined, 0, new Set())).toBe("Back & Biceps Builder");
    expect(workoutName(focusTitle(["chest", "shoulders", "triceps"]), "muscle", "Cable Curl", 1, new Set())).not.toContain("& Curl");
    expect(workoutName(focusTitle(["back", "biceps"]), "muscle", "Cable Curl", 1, new Set())).not.toContain("& Curl");
    expect(workoutName(focusTitle(["biceps"]), "muscle", "Cable Curl", 1, new Set())).toBe("Biceps & Curl");
  });
  it("keeps the retired pairs valid and maps them to their two cards in the picker", () => {
    expect(isFocusKey("back_bis")).toBe(true);
    expect(isFocusKey("chest_tris")).toBe(true);
    expect(focusTitle(["back_bis"])).toBe("Back & Bis");
    expect(focusPhrase(["chest_tris"])).toBe("chest and triceps");
    expect(pickerFocus(["back_bis"])).toEqual(["back", "biceps"]);
    expect(pickerFocus(["chest_tris", "chest", "core"])).toEqual(["chest", "triceps", "core"]);
    expect(partsForFocus(["back", "biceps"])).toEqual(partsForFocus(["back_bis"]));
    expect(partsForFocus(["chest", "triceps"])).toEqual(partsForFocus(["chest_tris"]));
  });
  it("merges many picks with no duplicate parts", () => {
    const parts = partsForFocus(["push", "chest", "triceps", "arms", "biceps", "pull", "back"]);
    expect(new Set(parts).size).toBe(parts.length);
    expect([...parts].sort()).toEqual([...new Set([...partsForFocus(["push"]), ...partsForFocus(["pull"])])].sort());
  });
  it("merges two picks into one set of parts with no duplicates", () => {
    const parts = partsForFocus(["pull", "back_bis"]);
    expect(new Set(parts).size).toBe(parts.length);
    expect(parts).toEqual(expect.arrayContaining(["back_lats", "traps_lower", "delts_rear", "biceps_brachialis"]));
    expect(focusTitle(["glutes", "core"])).toBe("Glutes & Core");
  });
  it("bodyweight is always allowed and Full gym covers everything", () => {
    expect([...allowedEquipment([])]).toEqual(["bodyweight"]);
    expect(allowedEquipment(["gym"]).has("barbell")).toBe(true);
    expect(allowedEquipment(["dumbbells"]).has("barbell")).toBe(false);
  });
  it("difficulty must be at or below the level", () => {
    expect(levelAllows("beginner", "intermediate")).toBe(false);
    expect(levelAllows("intermediate", "intermediate")).toBe(true);
    expect(levelAllows("advanced", "beginner")).toBe(true);
  });
  it("goal sets the dose", () => {
    expect(doseFor("muscle", true, false)).toMatchObject({ sets: 3, reps: "10", restSeconds: 90 });
    expect(doseFor("strength", true, false)).toMatchObject({ sets: 4, reps: "5", restSeconds: 150 });
    expect(doseFor("strength", false, false)).toMatchObject({ sets: 3, reps: "8" });
    expect(doseFor("fat", false, false)).toMatchObject({ reps: "15", restSeconds: 30 });
    expect(doseFor("active", false, true)).toMatchObject({ sets: 2, seconds: 30 });
  });
});

describe("buildMatches", () => {
  const library = backLibrary();
  it("keeps compound and isolation order stable, including barbell curls and face pulls", () => {
    const moves = [
      ex(["back_upper"], { name: "Barbell Row", equipment: "barbell" }),
      ex(["back_upper", "delts_rear"], { name: "Face Pull" }),
      ex(["biceps_brachialis"], { name: "Reverse Curl", equipment: "barbell" }),
      ex(["back_lats"], { name: "Pull-Up", equipment: "bodyweight" }),
      ex(["back_lower"], { name: "Rack Pull", equipment: "barbell" }),
    ];
    expect(compoundFirst(moves).map((m) => m.name)).toEqual(["Barbell Row", "Pull-Up", "Rack Pull", "Face Pull", "Reverse Curl"]);
    expect(isCompound(ex(["biceps_long"], { name: "Barbell Curl", equipment: "barbell" }))).toBe(false);
    expect(moves.map((m) => m.name)).toEqual(["Barbell Row", "Face Pull", "Reverse Curl", "Pull-Up", "Rack Pull"]);
  });
  it("warm-ups use light activation, never main pull-up or chin-up lifts", () => {
    const mobility = ["Cat-Cow", "Band Pull-Aparts", "Superman", "Scap Pulls", "Light Hangs"].map((name) => ex(["back_lower"], { name, equipment: name.startsWith("Band") ? "band" : "bodyweight" }));
    const lifts = ["Chin-Up", "Pull-Up", "Squat", "Deadlift", "Push-Up"].map((name) => ex(["back_lats"], { name, equipment: "bodyweight" }));
    for (const m of mobility) expect(isMatchWarmup(m)).toBe(true);
    for (const m of lifts) expect(isMatchWarmup(m)).toBe(false);
    const workouts = buildMatches({ ...base, library: [...library, ...mobility, ...lifts] }).workouts;
    expect(workouts.length).toBeGreaterThan(0);
    for (const w of workouts) {
      expect(w.warmup).toHaveLength(2);
      expect(w.warmup.every((m) => mobility.some((e) => e.id === m.exerciseId))).toBe(true);
    }
  });
  it("the chosen 30 minutes produces five working exercises and survives deck resume", () => {
    const workouts = buildMatches({ ...base, library, minutes: 30 }).workouts;
    expect(workouts.length).toBeGreaterThan(0);
    for (const w of workouts) {
      expect(w.minutes).toBe(30);
      expect(w.moves).toHaveLength(5);
    }
    const deck: DeckState = { day: base.today, focus: base.focus, minutes: 30, workouts, reason: null, pos: 0, decisions: [] };
    const restored = JSON.parse(JSON.stringify(swipe(deck, "skip"))) as DeckState;
    expect(restored.minutes).toBe(30);
    expect(restored.workouts[restored.pos]?.minutes).toBe(30);
    expect(restored.workouts[restored.pos]?.moves).toHaveLength(5);
  });
  it("never uses cardio, stretching, out-of-level, other-equipment or off-target moves", () => {
    const pool = candidatesFor({ ...base, library }, BACK_BIS);
    const names = pool.map((p) => p.name);
    expect(names).not.toContain("Rowing machine");
    expect(names).not.toContain("Lat stretch");
    expect(names).not.toContain("Barbell row");
    expect(names).not.toContain("Muscle-up");
    expect(names).not.toContain("Squat");
  });
  it("covers every part when time allows, with the count from the time and big moves first", () => {
    const { workouts } = buildMatches({ ...base, library });
    expect(workouts.length).toBeGreaterThan(0);
    for (const w of workouts) {
      expect(w.coverage).toBe("every");
      expect(w.moves).toHaveLength(EXERCISE_COUNT[45]);
      const covered = new Set(w.moves.flatMap((m) => m.parts));
      for (const p of BACK_BIS) expect(covered.has(p)).toBe(true);
      const firstIsolation = w.moves.findIndex((m) => !isCompound(m));
      if (firstIsolation >= 0) expect(w.moves.slice(firstIsolation).every((m) => !isCompound(m))).toBe(true);
    }
  });
  for (const focus of ["back_bis", "pull", "arms"] as const) {
    for (const equipment of ["gym", "dumbbells"] as const) {
      for (const minutes of [20, 30, 45, 60] as const) {
        it(`${focus} ${minutes} min with ${equipment} covers long, short and brachialis in every match`, () => {
          const { workouts } = buildMatches({ ...base, focus: [focus], equipment: [equipment], minutes, library });
          expect(workouts.length).toBeGreaterThan(0);
          const target = partsForFocus([focus]);
          for (const w of workouts) {
            const covered = new Set(w.moves.flatMap((m) => m.parts));
            expect(covered.has("biceps_long")).toBe(true);
            expect(covered.has("biceps_short")).toBe(true);
            expect(covered.has("biceps_brachialis")).toBe(true);
            expect(w.moves.some((m) => /hammer|reverse|cross.body/i.test(m.name) && m.parts.includes("biceps_brachialis"))).toBe(true);
            expect(w.coverage).toBe(target.every((p) => covered.has(p)) ? "every" : "main");
          }
        });
      }
    }
  }
  it("keeps the main-parts fallback when no brachialis move fits the setup", () => {
    const withoutBrachialis = library.filter((e) => !e.parts.includes("biceps_brachialis"));
    const { workouts } = buildMatches({ ...base, library: withoutBrachialis, minutes: 20 });
    expect(workouts.length).toBeGreaterThan(0);
    for (const w of workouts) {
      expect(w.moves.some((m) => m.parts.includes("biceps_brachialis"))).toBe(false);
      expect(w.coverage).toBe("main");
    }
  });
  it("marks main parts when the time is too short", () => {
    // Two reserved curl slots leave only two moves for five back parts at 20 minutes.
    expect(buildMatches({ ...base, library, minutes: 20 }).workouts[0]!.coverage).toBe("main");
    const singles = BACK_BIS.flatMap((p) => [ex([p]), ex([p]), ex([p])]);
    const { workouts } = buildMatches({ ...base, library: singles, minutes: 20 });
    expect(workouts[0]!.moves).toHaveLength(4);
    expect(workouts[0]!.coverage).toBe("main");
    expect(timeNote({ ...base, library: singles }, 20)).toBe("Pick 60 min or more to hit every part of your back and biceps.");
    expect(timeNote({ ...base, library: singles }, 60)).toBeNull();
    // Many picks: nine parts across three cards, then twelve parts no time can reach.
    const nine = [...partsForFocus(["chest", "biceps", "triceps"])].flatMap((p) => [ex([p]), ex([p]), ex([p])]);
    expect(timeNote({ ...base, focus: ["chest", "biceps", "triceps"], library: nine }, 20)).toBe("Pick 60 min or more to hit every part of your chest, biceps and triceps.");
    expect(timeNote({ ...base, focus: ["chest", "biceps", "triceps"], library: nine }, 60)).toBeNull();
    const wide = [...BACK_BIS, "chest_upper", "chest_middle", "chest_lower"].flatMap((p) => [ex([p]), ex([p])]);
    expect(timeNote({ ...base, focus: ["back", "biceps", "chest"], library: wide }, 60)).toBe("Even 60+ min works the main parts of your back, biceps and chest.");
    expect(buildMatches({ ...base, focus: ["back", "biceps", "chest"], library: wide, minutes: 60 }).workouts[0]!.name).toContain("Back, Biceps & Chest");
  });
  it("no two workouts share more than half their exercises", () => {
    const { workouts } = buildMatches({ ...base, library });
    for (let i = 0; i < workouts.length; i++)
      for (let j = i + 1; j < workouts.length; j++) {
        const a = workouts[i]!.moves.map((m) => m.exerciseId);
        const b = workouts[j]!.moves.map((m) => m.exerciseId);
        expect(overlap(a, b)).toBeLessThanOrEqual(Math.floor(Math.max(a.length, b.length) / 2));
      }
  });
  it("returns what exists with a reason when fewer than 12 are possible", () => {
    const tiny = [ex(["glutes_max", "glutes_medius"]), ex(["glutes_max"]), ex(["glutes_medius"])];
    const res = buildMatches({ ...base, focus: ["glutes"], library: tiny, minutes: 20 });
    expect(res.workouts.length).toBeLessThan(12);
    expect(res.reason).toBeTruthy();
  });
  it("moves workouts seen in the last two weeks to the back and marks repeats", () => {
    const first = buildMatches({ ...base, library }).workouts;
    const seenSig = first[0]!.signature;
    const again = buildMatches({ ...base, library, history: [{ signature: seenSig, action: "start", day: "2026-11-24" }] }).workouts;
    const idx = again.findIndex((w) => w.signature === seenSig);
    if (idx >= 0) {
      expect(idx).toBe(again.length - 1);
      expect(again[idx]!.lastDone).toBe("2026-11-24");
    }
  });
  it("names never repeat within a deck", () => {
    const names = buildMatches({ ...base, library }).workouts.map((w) => w.name);
    expect(new Set(names).size).toBe(names.length);
    expect(workoutName("Pull", "muscle", "Dumbbell Curl", 1, new Set())).toBe("Pull & Curl");
    expect(workoutName("Back & Bis", "muscle", undefined, 0, new Set())).toBe("Back & Bis Builder");
  });
});

describe("exercise popularity", () => {
  const nicheFixtures = [
    ex(["back_lower", "glutes_max"], { id: "thoracic-bridge", name: "Thoracic Bridge", equipment: "bodyweight", logType: "timed", difficulty: "intermediate" }),
    ex(["biceps_brachialis", "biceps_brachioradialis"], { id: "zottman-curl", name: "Zottman Curl", variationGroup: "bicep-curl" }),
    ex(["triceps_lateral"], { id: "crab-dips", name: "Crab Dips", equipment: "bodyweight", variationGroup: "plank" }),
    ex(["chest_middle"], { id: "db-svend-press", name: "Dumbbell Svend Press" }),
    ex(["quads_rectus"], { id: "reverse-nordic-curl", name: "Reverse Nordic Curl", equipment: "bodyweight", variationGroup: "leg-extension" }),
  ];
  const popularityFocuses = ["back_bis", "pull", "arms", "push", "legs", "chest_tris"] as const;
  const allParts = [...new Set(popularityFocuses.flatMap((focus) => partsForFocus([focus])))];
  const ordinaryAlternatives = allParts.flatMap((part) => [ex([part], { equipment: "machine" }), ex([part], { equipment: "machine" }), ex([part], { equipment: "machine" })]);
  const library = [...ordinaryAlternatives, ...nicheFixtures];

  it("tiers real IDs, defaults unknown IDs to common and applies the approved scores", () => {
    expect(exercisePopularity("barbell-row")).toBe("staple");
    expect(exercisePopularity("thoracic-bridge")).toBe("niche");
    expect(exercisePopularity("an-untiered-library-move")).toBe("common");
    expect([exercisePopularityScore("barbell-row"), exercisePopularityScore("an-untiered-library-move"), exercisePopularityScore("thoracic-bridge")]).toEqual([30, 0, -60]);
  });

  for (const focus of popularityFocuses) {
    for (const minutes of [20, 30, 45, 60] as const) {
      it(`${focus} ${minutes} min never picks niche over a staple/common alternative`, () => {
        const { workouts } = buildMatches({ ...base, focus: [focus], equipment: ["gym"], minutes, library });
        expect(workouts.length).toBeGreaterThan(0);
        for (const workout of workouts) {
          expect(workout.moves.filter((move) => exercisePopularity(move.exerciseId) === "niche")).toEqual([]);
        }
      });
    }
  }

  it("uses a niche move when it is the only option for a required part", () => {
    const onlyNicheLowerBack = BACK_BIS.flatMap((part) => part === "back_lower"
      ? [nicheFixtures[0]!]
      : [ex([part], { equipment: "machine" }), ex([part], { equipment: "machine" }), ex([part], { equipment: "machine" })]);
    const { workouts } = buildMatches({ ...base, equipment: ["gym"], level: "intermediate", minutes: 60, library: onlyNicheLowerBack });
    expect(workouts.length).toBeGreaterThan(0);
    for (const workout of workouts) {
      expect(workout.moves.some((move) => move.exerciseId === "thoracic-bridge")).toBe(true);
      expect(workout.coverage).toBe("every");
    }
  });

  it("prefers ordinary warm-ups and orders swaps by popularity after shared parts", () => {
    const warmups = [
      ex(["core_rectus", "core_transverse"], { id: "plank", name: "Plank", equipment: "bodyweight", logType: "timed" }),
      ex(["core_rectus", "core_transverse"], { id: "dead-bug", name: "Dead Bug", equipment: "bodyweight", logType: "timed" }),
      ex(["core_rectus", "core_transverse"], { id: "high-plank", name: "High Plank", equipment: "bodyweight", logType: "timed" }),
      ex(["back_lower", "core_transverse"], { id: "bird-dog", name: "Bird-Dog", equipment: "bodyweight", logType: "timed" }),
      ex(["core_rectus", "core_transverse"], { id: "ring-plank", name: "Ring Plank", equipment: "other", logType: "timed", difficulty: "advanced" }),
      ex(["core_rectus", "core_transverse"], { id: "balance-dome-plank", name: "Balance Dome Plank", equipment: "other", logType: "timed" }),
    ];
    const coreParts = partsForFocus(["core"]);
    const coreLibrary = [...coreParts.flatMap((part) => [ex([part], { equipment: "machine" }), ex([part], { equipment: "machine" }), ex([part], { equipment: "machine" })]), ...warmups];
    const { workouts } = buildMatches({ ...base, focus: ["core"], level: "advanced", library: coreLibrary });
    expect(workouts.length).toBeGreaterThan(0);
    for (const workout of workouts) expect(workout.warmup.every((move) => exercisePopularity(move.exerciseId) !== "niche")).toBe(true);

    const current = ex(["glutes_max"], { id: "glute-bridge", name: "Glute Bridge", equipment: "bodyweight" });
    const swaps = matchSwapOptions(current, [
      current,
      nicheFixtures[0]!,
      ex(["glutes_max"], { id: "single-leg-glute-bridge", name: "Single Leg Glute Bridge", equipment: "bodyweight" }),
      ex(["glutes_max", "glutes_medius"], { id: "hip-thrust", name: "Barbell Hip Thrust", equipment: "barbell" }),
    ], ["gym"]);
    expect(swaps.map((move) => move.id)).toEqual(["hip-thrust", "single-leg-glute-bridge", "thoracic-bridge"]);
  });
});

describe("Full gym equipment preference", () => {
  const focuses = ["back_bis", "pull", "arms", "push", "legs", "chest_tris"] as const;
  const parts = [...new Set(focuses.flatMap((focus) => partsForFocus([focus])))];
  const library = parts.flatMap((part) => ["barbell", "dumbbell", "cable", "machine", "kettlebell", "band", "other"].flatMap((equipment) =>
    Array.from({ length: 3 }, (_, i) => ex([part], { equipment, name: `${equipment === "other" ? "TRX" : equipment} ${part === "biceps_brachialis" ? "Hammer Curl" : "Move"} ${i}` })),
  ));

  it("applies +25/-40 only with Full gym and leaves bodyweight staples neutral", () => {
    for (const equipment of ["barbell", "dumbbell", "cable", "machine"]) expect(gymEquipmentScore(ex([], { equipment }), ["gym"])).toBe(25);
    for (const equipment of ["kettlebell", "band", "other", "trx", "suspension"]) expect(gymEquipmentScore(ex([], { equipment }), ["gym"])).toBe(-40);
    for (const name of ["Pull-Up", "Chin-Up", "Dips", "Push-Up"]) expect(gymEquipmentScore(ex([], { name, equipment: "bodyweight" }), ["gym"])).toBe(0);
    for (const equipment of ["dumbbells", "kettlebells", "bands"] as const) expect(gymEquipmentScore(ex([], { equipment: "kettlebell" }), [equipment])).toBe(0);
  });
  for (const focus of focuses) for (const minutes of [20, 30, 45, 60] as const) {
    it(`${focus} ${minutes} min avoids alternate gym tools when standard tools cover the same parts`, () => {
      const { workouts } = buildMatches({ ...base, focus: [focus], equipment: ["gym"], minutes, library });
      expect(workouts.length).toBeGreaterThan(0);
      for (const workout of workouts) {
        expect(workout.moves).toHaveLength(EXERCISE_COUNT[minutes]);
        expect(workout.moves.every((move) => library.some((e) => e.id === move.exerciseId && ["barbell", "dumbbell", "cable", "machine"].includes(e.equipment)))).toBe(true);
      }
    });
  }
  it("keeps kettlebell-only matches on the member's tools", () => {
    const { workouts } = buildMatches({ ...base, equipment: ["kettlebells"], library });
    expect(workouts.length).toBeGreaterThan(0);
    for (const workout of workouts) expect(workout.moves.every((move) => library.some((e) => e.id === move.exerciseId && e.equipment === "kettlebell"))).toBe(true);
  });
  it("allows alternate tools for parts without a standard move at the member's level", () => {
    for (const equipment of ["kettlebell", "band", "other"]) {
      const fallback = library.filter((e) => !e.parts.includes("back_lower"));
      const only = ex(["back_lower"], { equipment });
      fallback.push(only, ex(["back_lower"], { equipment: "machine", difficulty: "advanced" }));
      const { workouts } = buildMatches({ ...base, equipment: ["gym"], minutes: 60, library: fallback });
      expect(workouts.length).toBeGreaterThan(0);
      for (const workout of workouts) expect(workout.moves.some((move) => move.exerciseId === only.id)).toBe(true);
    }
  });
  it("keeps a direct brachialis curl when standard tools only offer incidental compound coverage", () => {
    const fallback = library.filter((e) => !e.parts.includes("biceps_brachialis"));
    const hammer = ex(["biceps_brachialis", "biceps_brachioradialis"], { equipment: "kettlebell", name: "Kettlebell Hammer Curl" });
    fallback.push(hammer, ex(["biceps_brachialis", "back_lats"], { name: "Reverse Grip Row", equipment: "barbell" }));
    const { workouts } = buildMatches({ ...base, equipment: ["gym"], library: fallback });
    expect(workouts.length).toBeGreaterThan(0);
    for (const workout of workouts) expect(workout.moves.some((move) => move.exerciseId === hammer.id)).toBe(true);
  });
  it("uses gym preference for warm-ups and swaps after shared parts, without changing home-tool ordering", () => {
    const warmups = [ex(["back_lower"], { equipment: "band", name: "Band Glute Activation" }), ex(["back_lower"], { equipment: "bodyweight", name: "Superman" }), ex(["back_lower"], { equipment: "bodyweight", name: "Cat Cow" })];
    const { workouts } = buildMatches({ ...base, equipment: ["gym"], library: [...library, ...warmups] });
    expect(workouts.length).toBeGreaterThan(0);
    for (const workout of workouts) expect(workout.warmup.map((m) => m.exerciseId)).not.toContain(warmups[0]?.id);
    const current = ex(["back_lats", "back_upper"]);
    const kb = ex(current.parts, { equipment: "kettlebell", name: "A Kettlebell Row" });
    const db = ex(current.parts, { equipment: "dumbbell", name: "Z Dumbbell Row" });
    const partial = ex(["back_lats"], { equipment: "machine" });
    expect(matchSwapOptions(current, [kb, db, partial], ["gym"]).map((e) => e.id)).toEqual([db.id, kb.id, partial.id]);
    expect(matchSwapOptions(current, [kb, db], ["kettlebells", "dumbbells"]).map((e) => e.id)).toEqual([kb.id, db.id]);
  });
});

describe("card bits", () => {
  it("repeat pill", () => {
    expect(repeatPill(null, "2026-12-02")).toBe("✦ New for you");
    expect(repeatPill("2026-11-24", "2026-12-02")).toBe("You did this last Tuesday");
  });
  it("grid widens tiles to fill spare slots", () => {
    expect(gridLayout(3).tiles[0]).toMatchObject({ colSpan: 2, rowSpan: 2 });
    const five = gridLayout(5);
    expect(five.rows).toBe(2);
    expect(five.tiles.map((t) => t.colSpan)).toEqual([2, 1, 1, 1, 1]);
    const four = gridLayout(4);
    expect(four.tiles.map((t) => t.colSpan)).toEqual([2, 1, 1, 2]);
    const seven = gridLayout(7);
    expect(seven.rows).toBe(3);
    expect(seven.tiles.map((t) => t.colSpan)).toEqual([2, 1, 1, 1, 1, 1, 2]);
    expect(gridLayout(9).tiles.every((t) => t.colSpan === 1)).toBe(true);
    const twelve = gridLayout(12);
    expect(twelve.tiles).toHaveLength(9);
    expect(twelve.tiles[8]!.more).toBe(4);
  });
});

describe("deck state", () => {
  const w = (s: string) => ({ signature: s }) as DeckState["workouts"][number];
  const deck: DeckState = { day: "2026-12-02", focus: ["push"], minutes: 30, workouts: [w("a"), w("b"), w("c")], reason: null, pos: 0, decisions: [] };
  it("swipe, undo and replay skipped", () => {
    const s1 = swipe(swipe(deck, "match"), "skip");
    expect(s1.pos).toBe(2);
    expect(matchesOf(s1).map((x) => x.signature)).toEqual(["a"]);
    expect(skippedOf(s1).map((x) => x.signature)).toEqual(["b"]);
    expect(undo(s1).pos).toBe(1);
    const r = replaySkipped(swipe(s1, "skip"));
    expect(r.workouts.map((x) => x.signature)).toEqual(["a", "b", "c"]);
    expect(r.pos).toBe(1);
  });
});

describe("swap after matching", () => {
  it("only moves that work the same part and fit the equipment", () => {
    const cur = ex(["glutes_max"], { id: "hip-thrust" });
    const lib = [cur, ex(["glutes_max"], { id: "db-bridge" }), ex(["glutes_max"], { id: "bb-thrust", equipment: "barbell" }), ex(["quads_rectus"], { id: "leg-ext" }), ex(["glutes_max"], { id: "bw-bridge", equipment: "bodyweight" })];
    const ids = matchSwapOptions(cur, lib, ["dumbbells"]).map((o) => o.id);
    expect(ids).toEqual(expect.arrayContaining(["db-bridge", "bw-bridge"]));
    expect(ids).not.toContain("bb-thrust");
    expect(ids).not.toContain("leg-ext");
    expect(alsoWorksLine(["glutes_max"])).toBe("Also works your gluteus maximus");
    expect(alsoWorksLine([])).toBeNull();
    expect(alsoWorksLine(["back_lats", "biceps_long"])).toBe("Also works your lats and biceps long head");
  });
  it("swap keeps sets and rest", () => {
    const out = swapInWorkout([{ exerciseId: "a", sets: 4, reps: "8", restSeconds: 90 }], "a", { id: "b", logType: "reps" });
    expect(out).toEqual([{ exerciseId: "b", sets: 4, reps: "8", restSeconds: 90 }]);
    expect(swapInWorkout([{ exerciseId: "a", sets: 3, reps: "10" }], "a", { id: "p", logType: "timed" })[0]).toEqual({ exerciseId: "p", sets: 3, seconds: 30 });
  });
});
