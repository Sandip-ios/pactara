import { describe, expect, it } from "vitest";
import {
  addCircuit, addToCircuit, blocksOf, circuitNote, circuitRestLine, circuitTitle, cleanCircuits, dropEditedCircuits, memberLine, moveCircuit, moveExercise, removeCircuit, restoreRemoved,
  roundDose, sectionsOf, setCircuit, slotsOf, stepRest, ungroupCircuit, withSessionCircuits, workText, type Circuit,
} from "../workout-circuit";
import { withoutCircuits } from "../workout-circuit";
import { workoutMinutes } from "../workout-dose";
import { newItemDose, pillText, savePayload, stepTime, withDoseKind, type BuilderItem } from "../new-workout-builder";
import { itemsFromLoggedWorkout, itemsFromSnapshot, ogLines, shareDescription, sharedMeta, snapshotKey, snapshotOf, withSourceCircuits, withSourceRest, type TemplateItem } from "../workout-share";
import { mergeTemplate, changesLine, hasStructuralChange } from "../workout-update";
import { copyEdited, toCard } from "../discover-workouts";
import { swapInWorkout } from "../workout-match";
import { postWorkoutDetail } from "../post-sections";

const c = (rounds = 3, restAfterRound = 60, id = "c1"): Circuit => ({ id, rounds, restAfterRound });
const it1 = (key: string, circuit?: Circuit, more: Partial<BuilderItem> = {}): BuilderItem => ({ key, exerciseId: key, sets: circuit?.rounds ?? 4, reps: "10", tip: "", ...(circuit ? { circuit } : {}), ...more });
const keys = (items: readonly BuilderItem[]) => items.map((i) => (i.circuit ? `${i.circuit.id}:${i.key}` : i.key)).join(" ");
const tabata = (rounds: number): TemplateItem[] => cleanCircuits(["A", "B", "C", "D", "E", "F"].map((exerciseId) => ({ exerciseId, sets: 1, reps: "20 sec", seconds: 20, restSeconds: 10, circuit: c(rounds, 10) })));

describe("cleaning", () => {
  it("leaves a workout without circuits exactly as it is", () => {
    const list = [{ exerciseId: "a", sets: 3, restSeconds: 90 }];
    expect(cleanCircuits(list)).toBe(list);
  });
  it("sets always equal rounds, and the first item's rounds and rest count", () => {
    const out = cleanCircuits([{ sets: 9, circuit: c(3) }, { sets: 1, circuit: { id: "c1", rounds: 8, restAfterRound: 5 } }]);
    expect(out.map((i) => [i.sets, i.circuit])).toEqual([[3, c(3)], [3, c(3)]]);
  });
  it("one exercise left is a normal exercise with that many sets", () => {
    expect(cleanCircuits([{ sets: 3, circuit: c(3, 45), restSeconds: 10 }])).toEqual([{ sets: 3, restSeconds: 45 }]);
  });
  it("rounds stay within 1 to 20 and rest within 0 to 600", () => {
    const [a] = cleanCircuits([{ sets: 1, circuit: { id: "x", rounds: 99, restAfterRound: 5000 }, restSeconds: 900 }, { sets: 1, circuit: { id: "x", rounds: 99, restAfterRound: 0 } }]);
    expect(a).toEqual({ sets: 20, restSeconds: 600, circuit: { id: "x", rounds: 20, restAfterRound: 600 } });
    expect(cleanCircuits([{ sets: 1, circuit: { id: "x", rounds: 0, restAfterRound: -4 } }, { sets: 1, circuit: { id: "x" } }])[0]).toEqual({ sets: 1, circuit: { id: "x", rounds: 1, restAfterRound: 0 } });
  });
  it("the same id further down is a circuit of its own", () => {
    const out = cleanCircuits([it1("a", c()), it1("b", c()), it1("x"), it1("d", c()), it1("e", c()), it1("y"), it1("z", c())]);
    expect(keys(out)).toBe("c1:a c1:b x c2:d c2:e y z");
  });
  it("junk in place of a circuit is dropped", () => {
    expect(cleanCircuits([{ sets: 3, circuit: "no" }, { sets: 2, circuit: { rounds: 3 } }])).toEqual([{ sets: 3 }, { sets: 2 }]);
  });
  it("changing sets of one exercise in the classic editor makes normal sets of that circuit only", () => {
    expect(dropEditedCircuits([it1("a", c()), { ...it1("b", c()), sets: 5 }, it1("d", c(2, 0, "c2")), it1("e", c(2, 0, "c2"))]).map((i) => [i.sets, i.circuit?.id])).toEqual([[3, undefined], [5, undefined], [2, "c2"], [2, "c2"]]);
  });
});

describe("minutes", () => {
  it.each([[1, 3], [3, 9]])("6 times 20 seconds with 10 rest, %i round(s), is %i minutes", (rounds, minutes) => expect(workoutMinutes(tabata(rounds))).toBe(minutes));
  it("each side counts twice, and rest after the round is between rounds only", () => {
    // 2 rounds of (30 x 2 + 30) + one rest of 60 = 240 seconds.
    expect(workoutMinutes(cleanCircuits([{ sets: 1, reps: "30 sec each", circuit: c(2, 60) }, { sets: 1, reps: "30 sec", circuit: c(2, 60) }]))).toBe(4);
  });
  it("exercises with reps use the usual estimate per set", () => {
    const list = [{ sets: 4, reps: "8" }, { sets: 3, reps: "10" }, ...[1, 2, 3, 4].map(() => ({ sets: 3, reps: "15", circuit: c(3) }))];
    expect(workoutMinutes(list)).toBe(workoutMinutes([{ sets: 19, reps: "10" }]));
  });
});

describe("words", () => {
  it("two are a superset, three or more a circuit", () => {
    expect(circuitTitle(2, 3)).toBe("Superset · 3 rounds");
    expect(circuitTitle(3, 1)).toBe("Circuit · 1 round");
  });
  it("a dose is for one round", () => {
    expect([{ reps: "15" }, { reps: "10 each" }, { reps: "20 sec" }, { reps: "45 seconds each side" }, { seconds: 30 }].map(roundDose)).toEqual(["15", "10 each", "20 sec", "45 sec each", "30 sec"]);
  });
  it("the rest in a row is the one that really follows", () => {
    expect(memberLine(tabata(3), 0, c(3, 10))).toBe("20 sec, then 10 sec rest");
    expect(memberLine(tabata(3), 5, c(3, 10))).toBe("20 sec, then 10 sec rest");
    expect(memberLine(tabata(1), 5, c(1, 10))).toBe("20 sec");
  });
  it("cards say rounds, or name the circuit beside other exercises", () => {
    expect(circuitNote(tabata(3))).toBe("3 rounds");
    expect(circuitNote([{}, ...tabata(3)])).toBe("3-round circuit");
    expect(circuitNote([{}])).toBeNull();
    expect(workText([{}, ...tabata(3)], 19)).toBe("19 sets · 3-round circuit");
    expect(circuitRestLine([{}, {}], c(3, 60))).toBe("Rest 60 sec after each round");
  });
  it("cards on a page follow the workout's order", () => {
    expect(sectionsOf([it1("a"), it1("b"), it1("d", c()), it1("e", c()), it1("f")]).map((s) => [s.type, s.items.length, s.start])).toEqual([["normal", 2, 0], ["circuit", 2, 2], ["normal", 1, 4]]);
  });
});

describe("editing", () => {
  const list = [it1("a"), it1("b"), it1("d", c()), it1("e", c()), it1("f", c()), it1("g")];
  const move = (key: string, to: number, from = list) => cleanCircuits(moveExercise(from, from.find((i) => i.key === key)!, to));
  // The other rows without "a": b, header, d, e, f, footer, g
  it("adds a circuit of 2 or more with 3 rounds, no rest between and 60 after", () => {
    const made = addCircuit([it1("a")], [it1("x", undefined, { restSeconds: 90 }), it1("y")]);
    expect(made.slice(1)).toEqual([it1("x", c()), it1("y", c())]);
    expect(addCircuit([it1("a")], [it1("x")])).toHaveLength(1);
  });
  it("adds to a circuit with its rounds and rest", () => {
    const rested = setCircuit(list, "c1", { restBetween: 15 });
    expect(keys(addToCircuit(rested, "c1", [it1("n")]))).toBe("a b c1:d c1:e c1:f c1:n g");
    expect(addToCircuit(rested, "c1", [it1("n")])[5]).toEqual(it1("n", c(), { restSeconds: 15 }));
  });
  it("drags an exercise in, within and out", () => {
    expect(keys(move("a", 2))).toBe("b c1:a c1:d c1:e c1:f g");
    expect(move("a", 2)[1]).toMatchObject({ sets: 3 });
    expect(keys(move("a", 1))).toBe("b a c1:d c1:e c1:f g");
    expect(keys(move("d", 5))).toBe("a b c1:e c1:f c1:d g");
    expect(keys(move("d", 6))).toBe("a b c1:e c1:f d g");
  });
  it("passing through a circuit changes nothing for good", () => {
    const original = list[0]!;
    const through = moveExercise(list, original, 3);
    expect(moveExercise(through, original, 0)).toEqual(list);
  });
  it("dragging one of two out leaves two normal exercises", () => {
    const two = [it1("d", c()), it1("e", c())];
    expect(keys(cleanCircuits(moveExercise(two, two[0]!, 0)))).toBe("d e");
  });
  it("the whole circuit moves by its own handle", () => {
    expect(keys(moveCircuit(list, "c1", 0))).toBe("c1:d c1:e c1:f a b g");
    expect(keys(moveCircuit(list, "c1", 3))).toBe("a b g c1:d c1:e c1:f");
  });
  it("header and footer are rows around the exercises", () => {
    expect(slotsOf(list).map((s) => s.key)).toEqual(["a", "b", "open-c1", "d", "e", "f", "close-c1", "g"]);
  });
  it("removing down to one makes it normal, and undo brings the circuit back", () => {
    const two = [it1("a"), it1("d", c()), it1("e", c())];
    const after = cleanCircuits(two.filter((i) => i.key !== "d"));
    expect(keys(after)).toBe("a e");
    expect(restoreRemoved(after, two, "d")).toEqual(two);
  });
  it("undo of a normal exercise keeps what changed since", () => {
    const after = setCircuit(list.filter((i) => i.key !== "b"), "c1", { rounds: 5 });
    const back = restoreRemoved(after, list, "b");
    expect(keys(back)).toBe("a b c1:d c1:e c1:f g");
    expect(back[2]?.circuit?.rounds).toBe(5);
  });
  it("turns into normal exercises, or goes away", () => {
    expect(ungroupCircuit(list, "c1").map((i) => [i.key, i.sets, i.restSeconds])).toContainEqual(["d", 3, 60]);
    expect(keys(removeCircuit(list, "c1"))).toBe("a b g");
  });
  it("rest moves along the steps and keeps an imported value until it is changed", () => {
    expect([stepRest(0, 1), stepRest(25, 1), stepRest(25, -1), stepRest(5, -1), stepRest(180, 1), stepRest(0, -1)]).toEqual([10, 30, 20, 0, 180, 0]);
  });
  it("a dose is reps or time", () => {
    const timed = withDoseKind(it1("a", c()), "time");
    expect(pillText(timed)).toBe("30 sec");
    expect(savePayload({ workoutId: null, name: "x", equipment: null, items: [timed, it1("b", c())] }).exercises[0]).toEqual({ exerciseId: "a", sets: 3, reps: "30 sec", seconds: 30, circuit: c() });
    expect(withDoseKind(timed, "reps")).toEqual(it1("a", c()));
    expect(newItemDose("timed").sets).toBe(3);
    expect([stepTime(20, 1), stepTime(60, 1), stepTime(60, -1), stepTime(5, -1), stepTime(33, 1)]).toEqual([25, 75, 55, 5, 35]);
  });
});

describe("sharing and copying", () => {
  const mixed: TemplateItem[] = [{ exerciseId: "z", sets: 4, reps: "8", restSeconds: 90 }, ...tabata(3)];
  const snap = snapshotOf(mixed, () => "reps");
  it("a circuit survives share link and copy", () => {
    expect(itemsFromSnapshot(snap)).toEqual(mixed);
    expect(blocksOf(snap)).toHaveLength(2);
  });
  it("another circuit or other rounds make a new link; the same one is reused", () => {
    const key = (items: TemplateItem[]) => snapshotKey("x", snapshotOf(items, () => "reps"));
    expect(key(mixed)).toBe(key(mixed.map((i) => ({ ...i }))));
    expect(key(tabata(3))).not.toBe(key(tabata(4)));
    expect(key(setCircuit(tabata(3), "c1", { restAfterRound: 20 }))).not.toBe(key(tabata(3)));
    expect(key(ungroupCircuit(tabata(3), "c1"))).not.toBe(key(tabata(3)));
  });
  it("cards and previews say 3 rounds", () => {
    const whole = snapshotOf(tabata(3), () => "reps");
    expect(sharedMeta(whole)).toBe("6 exercises · 3 rounds · about 9 min");
    expect(shareDescription("Maya", whole)).toBe("Maya shared a workout: 6 exercises · 3 rounds · about 9 min");
    expect(ogLines(whole.map((i) => ({ ...i, name: i.exerciseId })))).toEqual(["Circuit · 3 rounds", "A · 20 sec", "B · 20 sec"]);
  });
  it("the Discover listing, written without circuits, gets them from the workout", () => {
    const listed = snap.map(({ circuit: _c, restSeconds: _r, ...i }) => i);
    expect(withSourceRest(withSourceCircuits(listed, mixed), mixed)).toEqual(snap);
  });
  it("Discover cards say it, and a copy without the circuit counts as changed", () => {
    const facts = new Map(mixed.map((i) => [i.exerciseId, { name: i.exerciseId, primary: [], equipment: "bodyweight", imageStart: null, imageBg: null }]));
    const row = { code: "x", name: "X", exercises: snapshotOf(tabata(3), () => "reps"), equipment: null, cover_url: null, pactara: false, owner_name: "M", created_at: "", saves: 0, saves_week: 0, did_it: 0, my_copy_id: null, my_copy_name: null, my_copy_exercises: null };
    expect(toCard(row, facts)).toMatchObject({ circuit: "3 rounds", minutes: 9 });
    expect(copyEdited("X", row.exercises, "X", tabata(3))).toBe(false);
    expect(copyEdited("X", row.exercises, "X", ungroupCircuit(tabata(3), "c1"))).toBe(true);
  });
  it("a finished workout's circuit comes from its summary", () => {
    const logged = ["A", "B"].map((exerciseId) => ({ exerciseId, logType: "reps" as const, sets: [{ seconds: null, reps: 12 }, { seconds: null, reps: 10 }] }));
    const summary = { items: [{ exerciseId: "A", circuit: c(3) }, { exerciseId: "B", circuit: c(3) }] };
    expect(itemsFromLoggedWorkout(withSessionCircuits(logged, summary))).toEqual([{ exerciseId: "A", sets: 3, reps: "12", circuit: c(3) }, { exerciseId: "B", sets: 3, reps: "12", circuit: c(3) }]);
    expect(itemsFromLoggedWorkout(withSessionCircuits(logged, null))).toEqual([{ exerciseId: "A", sets: 2 }, { exerciseId: "B", sets: 2 }]);
  });
  it("a post's workout keeps the circuit for its sheet", () => {
    const move = (id: string) => ({ exerciseId: id, name: id, imageStart: null, logType: "reps" as const, sets: [{ reps: 5, seconds: null, isPr: false }], circuit: c(1) });
    const detail = postWorkoutDetail({ source: "saved", title: "x", minutes: 0, sets: 2, prCount: 0, moves: [move("a"), move("b")] }, true);
    expect(withSessionCircuits(detail.exercises, detail.summary).map((e) => e.circuit)).toEqual([c(1), c(1)]);
  });
  it("swapping one exercise keeps the circuit", () => {
    expect(swapInWorkout(tabata(3), "B", { id: "N", logType: "reps" })[1]).toEqual({ exerciseId: "N", sets: 3, restSeconds: 10, reps: "20 sec", circuit: c(3, 10) });
  });
});

describe("updating the saved workout after finishing", () => {
  const saved = [{ exerciseId: "A", sets: 3, reps: "15", circuit: c(3) }, { exerciseId: "B", sets: 3, reps: "10", circuit: c(3) }];
  const next = (rounds: number) => saved.map((s) => ({ exerciseId: s.exerciseId, sets: rounds, restSeconds: 0, circuit: c(rounds) }));
  it("nothing changed: no update offered", () => expect(hasStructuralChange(saved, next(3))).toBe(false));
  it("a round more is said once and saved", () => {
    expect(changesLine(saved, next(4), (id) => id)).toBe("4 rounds instead of 3.");
    expect(mergeTemplate(saved, next(4), () => "reps")).toEqual(saved.map((s) => ({ ...s, sets: 4, circuit: c(4) })));
  });
  it("a list that knows nothing about circuits does not lose them", () => {
    expect(mergeTemplate(saved, [{ exerciseId: "A", sets: 2 }, { exerciseId: "B", sets: 3 }], () => "reps")).toEqual(saved);
  });
  it("finishing in classic keeps the circuit's rest between exercises", () => {
    for (const restSeconds of [undefined, 10]) {
      const own = saved.map((s) => ({ ...s, ...(restSeconds ? { restSeconds } : {}) }));
      const classic = withoutCircuits(own).map((s) => ({ exerciseId: s.exerciseId, sets: s.sets, restSeconds: 60 }));
      expect(mergeTemplate(own, classic, () => "reps")).toEqual(own);
    }
  });
});
