import { describe, expect, it } from "vitest";
import { advanceSplit, dueSplitDay, keepSplitPlace, partForDate, splitWeek, trainingOrder, type SavedSplit, type SplitPart } from "@/lib/training-split";
import {
  afterStop, changeRows, changeSteps, clampWeek, closedLine, defaultOpenDay, doseText, heroButton, heroEyebrow, heroLine, mealLayout, mealsValue, movedFromDate, nextLine, nextWorkout,
  stopConfirm, stopMenu, weekDays, weekLimits, weekNav, weekPartPhotos, weekProgress, weekRangeLabel, type WeekSource,
} from "@/lib/week-plan";
import { EMPTY_SETUP_ANSWERS, type SetupAnswers } from "@/lib/plan-setup-flow";

/** Upper Lower on Mon, Tue, Thu, Fri; the workouts still to do alternate from Upper. */
const PARTS = ["Upper", "Lower"] as const;
function source(over: Partial<WeekSource<string>> & { today: string }): WeekSource<string> {
  return { startsOn: "2026-12-01", trainingDays: [0, 1, 3, 4], done: new Map(), active: new Set(), upcoming: (i) => PARTS[i % 2]!, ...over };
}
const statuses = (days: ReturnType<typeof weekDays<string>>) => days.map((d) => (d.slot.kind === "rest" ? "rest" : `${d.slot.status}:${d.slot.item}`));

describe("missed and moved to", () => {
  it("one missed day keeps its part and points at the next training day", () => {
    // Wed Dec 9: Monday done, Tuesday missed.
    const src = source({ today: "2026-12-09", done: new Map([["2026-12-07", "Upper"]]), upcoming: (i) => ["Lower", "Upper"][i % 2]! });
    const days = weekDays(src, "2026-12-07");
    expect(statuses(days)).toEqual(["done:Upper", "missed:Lower", "rest", "today:Lower".replace("today", "upcoming"), "upcoming:Upper", "rest", "rest"]);
    const tue = days[1]!.slot;
    expect(tue.kind === "workout" && tue.movedTo).toBe("2026-12-10");
    expect(closedLine({ status: "missed", minutes: 60, doneMinutes: null, movedTo: "2026-12-10", mains: 3 })).toBe("Moved to Thursday");
  });

  it("several missed days in a row show the same part and the same target", () => {
    // Fri Dec 11, nothing done this week: Mon, Tue and Thu all missed, the workout lands on today.
    const src = source({ today: "2026-12-11" });
    const days = weekDays(src, "2026-12-07");
    expect(statuses(days)).toEqual(["missed:Upper", "missed:Upper", "rest", "missed:Upper", "today:Upper", "rest", "rest"]);
    for (const i of [0, 1, 3]) { const s = days[i]!.slot; expect(s.kind === "workout" && s.movedTo).toBe("2026-12-11"); }
    const fri = days[4]!.slot;
    expect(fri.kind === "workout" && fri.movedFrom).toBe("2026-12-07");
    expect(heroEyebrow({ date: "2026-12-11", today: "2026-12-11", movedFrom: "2026-12-07" })).toBe("Today · moved from Monday");
  });

  it("a missed day that was made up later points at the day it was done", () => {
    const src = source({ today: "2026-12-11", done: new Map([["2026-12-10", "Upper"]]), upcoming: (i) => ["Lower", "Upper"][i % 2]! });
    const days = weekDays(src, "2026-12-07");
    expect(statuses(days)).toEqual(["missed:Upper", "missed:Upper", "rest", "done:Upper", "today:Lower", "rest", "rest"]);
    const mon = days[0]!.slot;
    expect(mon.kind === "workout" && mon.movedTo).toBe("2026-12-10");
    expect(movedFromDate(src)).toBeNull();
  });

  it("across a week boundary: last week's missed day says only Missed, today still knows where it came from", () => {
    // Mon Dec 14; Friday Dec 11 was missed.
    const src = source({ today: "2026-12-14", done: new Map([["2026-12-10", "Upper"]]), upcoming: (i) => ["Lower", "Upper"][i % 2]! });
    const last = weekDays(src, "2026-12-07");
    const fri = last[4]!.slot;
    expect(fri.kind === "workout" && [fri.status, fri.item, fri.movedTo]).toEqual(["missed", "Lower", null]);
    expect(closedLine({ status: "missed", minutes: 60, doneMinutes: null, movedTo: null, mains: 3 })).toBe("");
    const mon = weekDays(src, "2026-12-14")[0]!.slot;
    expect(mon.kind === "workout" && [mon.status, mon.item, mon.movedFrom]).toEqual(["today", "Lower", "2026-12-11"]);
  });

  it("a missed day late in the week moves into next week", () => {
    // Sat Dec 12: Friday missed, the next training day is Monday.
    const src = source({ today: "2026-12-12", done: new Map([["2026-12-07", "Upper"], ["2026-12-08", "Lower"], ["2026-12-10", "Upper"]]), upcoming: (i) => ["Lower", "Upper"][i % 2]! });
    const fri = weekDays(src, "2026-12-07")[4]!.slot;
    expect(fri.kind === "workout" && fri.movedTo).toBe("2026-12-14");
    expect(nextWorkout(src)).toEqual({ date: "2026-12-14", item: "Lower" });
  });

  it("month and year ends", () => {
    // Fri Jan 1 2027: Thursday Dec 31 was missed; the week runs Dec 28 to Jan 3.
    const src = source({ today: "2027-01-01", done: new Map([["2026-12-28", "Upper"], ["2026-12-29", "Lower"]]) });
    const days = weekDays(src, "2026-12-28");
    expect(days.map((d) => d.date)).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(statuses(days)).toEqual(["done:Upper", "done:Lower", "rest", "missed:Upper", "today:Upper", "rest", "rest"]);
    const thu = days[3]!.slot;
    expect(thu.kind === "workout" && thu.movedTo).toBe("2027-01-01");
    expect(weekRangeLabel("2026-12-28")).toBe("Dec 28 to Jan 3");
    expect(weekRangeLabel("2027-02-22")).toBe("Feb 22 to Feb 28");
    expect(heroEyebrow({ date: "2027-01-01", today: "2026-12-30", movedFrom: null })).toBe("Friday 1");
  });

  it("a check-in without the split's workout is never missed, and days before the start are rest", () => {
    const src = source({ today: "2026-12-11", startsOn: "2026-12-08", active: new Set(["2026-12-08"]) });
    expect(statuses(weekDays(src, "2026-12-07"))).toEqual(["rest", "checked:null", "rest", "missed:Upper", "today:Upper", "rest", "rest"]);
  });

  it("counts the week: one segment per planned workout, finished ones filled", () => {
    const src = source({ today: "2026-12-09", done: new Map([["2026-12-07", "Upper"]]) });
    expect(weekProgress(weekDays(src, "2026-12-07"))).toEqual({ done: 1, total: 4, line: "1 of 4 workouts done" });
    expect(weekProgress(weekDays(source({ today: "2026-12-09", trainingDays: [] }), "2026-12-07")).line).toBeNull();
    expect(weekProgress(weekDays(source({ today: "2026-12-07", trainingDays: [0, 1, 2, 3, 4, 5, 6] }), "2026-12-07")).total).toBe(7);
  });

  it("past weeks show what happened, future weeks the projected order", () => {
    const src = source({ today: "2026-12-09", done: new Map([["2026-12-07", "Upper"], ["2026-12-08", "Lower"]]) });
    expect(statuses(weekDays(src, "2026-12-14"))).toEqual(["upcoming:Upper", "upcoming:Lower", "rest", "upcoming:Upper", "upcoming:Lower", "rest", "rest"]);
    expect(statuses(weekDays(src, "2026-11-30"))).toEqual(["rest", "missed:Upper", "rest", "missed:Upper", "missed:Upper", "rest", "rest"]);
    expect(defaultOpenDay("2026-12-07", "2026-12-09")).toBe("2026-12-09");
    expect(defaultOpenDay("2026-12-14", "2026-12-09")).toBeNull();
  });
});

describe("training on a rest day", () => {
  const split: SavedSplit = { split: "ul", days: [0, 1, 3, 4], startsOn: "2026-12-07", position: 1, lastDoneOn: "2026-12-07" };
  it("counts once when started from the app as the next workout, and not twice", () => {
    // Wed Dec 9 is a rest day; Lower is next.
    expect(advanceSplit(split, "2026-12-09")).toBeNull();
    expect(advanceSplit(split, "2026-12-09", "Upper")).toBeNull();
    const moved = advanceSplit(split, "2026-12-09", "Lower");
    expect(moved).toEqual({ position: 2, lastDoneOn: "2026-12-09" });
    const after = { ...split, ...moved! };
    expect(advanceSplit(after, "2026-12-09", "Upper")).toBeNull();
    expect(advanceSplit(after, "2026-12-09")).toBeNull();
    // That date shows the workout as done; the next training day shows the next part.
    expect(partForDate(after, "2026-12-09")).toMatchObject({ rest: false, part: "Lower" });
    expect(partForDate(after, "2026-12-10")).toMatchObject({ rest: false, part: "Upper" });
  });
  it("on the week: the rest day shows Done and the following training day the next part", () => {
    const src = source({ today: "2026-12-09", done: new Map([["2026-12-07", "Upper"], ["2026-12-09", "Lower"]]) });
    expect(statuses(weekDays(src, "2026-12-07"))).toEqual(["done:Upper", "missed:Lower", "done:Lower", "upcoming:Upper", "upcoming:Lower", "rest", "rest"]);
  });
});

describe("changing days or split keeps your place", () => {
  const days = (list: number[], today = "2026-12-09") => trainingOrder(list, new Date(`${today}T12:00:00Z`).getUTCDay() === 0 ? 6 : new Date(`${today}T12:00:00Z`).getUTCDay() - 1);
  const due = (s: SavedSplit) => dueSplitDay(s)?.part;
  it("the next workout stays the same part when the new week has it", () => {
    const old: SavedSplit = { split: "ul", days: [0, 1, 3, 4], startsOn: "2026-12-07", position: 1, lastDoneOn: "2026-12-08" };
    expect(due(old)).toBe("Lower");
    const next = { split: "ul" as const, days: days([0, 2, 4, 5, 6]) };
    const position = keepSplitPlace(old, next);
    expect(due({ ...old, ...next, position })).toBe("Lower");
    expect(position).toBe(splitWeek(next.split, next.days)!.findIndex((d) => d.part === "Lower"));
    // A new split without that part starts from its first workout.
    expect(keepSplitPlace(old, { split: "ppl", days: days([0, 2, 4]) })).toBe(0);
    expect(keepSplitPlace({ ...old, position: 0 }, { split: "gl", days: days([0, 1, 3, 4]) })).toBe(1);
    expect(keepSplitPlace(null, next)).toBe(0);
  });
  it("someone who trained today isn't offered a second workout today", () => {
    const old: SavedSplit = { split: "ul", days: [2, 3, 4, 0], startsOn: "2026-12-07", position: 1, lastDoneOn: "2026-12-09" };
    const next = { split: "full" as const, days: days([2, 4, 6]) };
    const changed: SavedSplit = { ...next, startsOn: "2026-12-09", position: keepSplitPlace(old, next), lastDoneOn: old.lastDoneOn };
    expect(advanceSplit(changed, "2026-12-09")).toBeNull();
    expect(advanceSplit(changed, "2026-12-09", due(changed) as SplitPart)).toBeNull();
    expect(advanceSplit(changed, "2026-12-11")).not.toBeNull();
  });
});

describe("which weeks can be viewed", () => {
  it("back stops at the week they started, forward at four weeks", () => {
    const l = weekLimits({ today: "2026-12-09", starts: ["2026-11-25", "2026-12-01", null], ends: [null] });
    expect(l).toEqual({ first: "2026-11-23", last: "2027-01-04" });
    expect(weekNav("2026-11-23", l)).toEqual({ prev: null, next: "2026-11-30" });
    expect(weekNav("2027-01-04", l)).toEqual({ prev: "2026-12-28", next: null });
    expect(clampWeek("2026-01-01", l)).toBe("2026-11-23");
    expect(clampWeek("2028-01-01", l)).toBe("2027-01-04");
  });
  it("a plan that ends sooner stops there; the later end wins; never more than four weeks", () => {
    expect(weekLimits({ today: "2026-12-09", starts: ["2026-12-01"], ends: ["2026-12-18"] }).last).toBe("2026-12-14");
    expect(weekLimits({ today: "2026-12-09", starts: ["2026-12-01"], ends: ["2026-12-18", "2026-12-30"] }).last).toBe("2026-12-28");
    expect(weekLimits({ today: "2026-12-09", starts: ["2026-12-01"], ends: ["2027-03-01"] }).last).toBe("2027-01-04");
    expect(weekLimits({ today: "2026-12-09", starts: ["2026-12-01"], ends: ["2026-12-18", null] }).last).toBe("2027-01-04");
    expect(weekLimits({ today: "2026-12-09", starts: [], ends: ["2026-11-01"] })).toEqual({ first: "2026-12-07", last: "2026-12-07" });
  });
});

describe("meal layouts", () => {
  it("0 to 12 meals", () => {
    const grids = Array.from({ length: 13 }, (_, n) => mealLayout(n, 0));
    expect(grids.map((g) => g.grid)).toEqual(["none", "wide", "two", "three", "four", "list", "list", "list", "list", "list", "list", "list", "list"]);
    expect(grids.map((g) => [g.mains, g.mainsMore])).toEqual([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [6, 2], [6, 3], [6, 4], [6, 5], [6, 6]]);
  });
  it("0 to 5 snacks", () => {
    expect(Array.from({ length: 6 }, (_, n) => { const l = mealLayout(3, n); return [l.snacks, l.snacksMore]; })).toEqual([[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [3, 2]]);
    expect(mealLayout(8, 4)).toEqual({ grid: "list", mains: 6, mainsMore: 2, snacks: 4, snacksMore: 0 });
  });
});

describe("wording", () => {
  it("closed day lines", () => {
    expect(closedLine({ status: "upcoming", minutes: 60, doneMinutes: null, movedTo: null, mains: 3 })).toBe("60\u00A0min · 3\u00A0meals");
    expect(closedLine({ status: "today", minutes: 60, doneMinutes: null, movedTo: null, mains: 1 })).toBe("60\u00A0min · 1\u00A0meal");
    expect(closedLine({ status: "upcoming", minutes: 45, doneMinutes: null, movedTo: null, mains: 0 })).toBe("45\u00A0min");
    expect(closedLine({ status: "done", minutes: 60, doneMinutes: 58, movedTo: null, mains: 3 })).toBe("58\u00A0min · 3\u00A0meals");
  });
  it("hero", () => {
    expect(heroLine({ abs: false, calves: true, exercises: 8, minutes: 60 })).toBe("With\u00A0calves · 8\u00A0exercises · 60\u00A0min");
    expect(heroButton({ isToday: true, done: false, running: false })).toMatchObject({ label: "Start", action: "start" });
    expect(heroButton({ isToday: true, done: false, running: true }).label).toBe("Resume");
    expect(heroButton({ isToday: true, done: true, running: false }).label).toBe("See workout");
    expect(heroButton({ isToday: false, done: false, running: true }).label).toBe("See workout");
    expect(nextLine("Upper", "2026-12-10", "2026-12-09")).toBe("Next: Upper, tomorrow");
    expect(nextLine("Upper", "2026-12-14", "2026-12-12")).toBe("Next: Upper, Monday");
    expect(doseText({ sets: 4, reps: "8-10" })).toBe("4 × 8 to 10");
    expect(doseText({ sets: 3, seconds: 30 })).toBe("3 × 30 sec");
  });
  it("a part trained twice in a week gets another photo the second time", () => {
    expect(weekPartPhotos(["Upper", "Lower", null, "Upper", "Lower"])).toEqual(["upper", "legs", null, "pull", "ham"]);
  });
});

describe("change plan and stop", () => {
  const a: SetupAnswers = { ...EMPTY_SETUP_ANSWERS, want: "both", goal: "muscle", experience: "some", equipment: ["gym"], days: [0, 1, 3, 4], split: "ul", diet: "classic", avoid: ["Peanuts"], dislikes: [], rhythm: "3-meals" };
  const o = { teen: false, mealsOn: true };
  it("rows show what they have", () => {
    expect(changeRows({ answers: a, workouts: "split", meals: true, mealsOn: true })).toEqual([
      { key: "days", title: "Training days", value: "Mon, Tue, Thu, Fri" },
      { key: "split", title: "Workout split", value: "Upper Lower" },
      { key: "goal", title: "Goal and equipment", value: "Build muscle, full gym" },
      { key: "meals", title: "Meals", value: "Classic, no peanuts" },
    ]);
    expect(changeRows({ answers: a, workouts: "plan", meals: false, mealsOn: true }).map((r) => r.key)).toEqual(["days", "goal", "add-meals"]);
    expect(changeRows({ answers: a, workouts: null, meals: true, mealsOn: true })[0]).toEqual({ key: "add-work", title: "Add workouts", value: "Know what to train each day" });
    expect(changeRows({ answers: a, workouts: "split", meals: false, mealsOn: false }).map((r) => r.key)).toEqual(["days", "split", "goal"]);
    expect(mealsValue({ diet: "vegan", avoid: ["None"], dislikes: [] })).toBe("Vegan");
    expect(mealsValue({ diet: "classic", avoid: ["Halal", "No pork", "Dairy"], dislikes: ["Mushrooms"] })).toBe("Classic, halal, no pork, no dairy, no mushrooms");
  });
  it("each row opens only its own screens", () => {
    expect(changeSteps("days", a, o)).toEqual(["days"]);
    // Upper Lower isn't offered for three days: the split screen follows.
    expect(changeSteps("days", { ...a, days: [0, 2, 4] }, o)).toEqual(["days", "split"]);
    expect(changeSteps("split", a, o)).toEqual(["split"]);
    expect(changeSteps("goal", a, o)).toEqual(["goal", "experience", "equipment"]);
    expect(changeSteps("meals", a, o)).toEqual(["diet", "avoid", "rhythm"]);
    expect(changeSteps("days", { ...a, goal: "run", split: null }, o)).toEqual(["days"]);
  });
  it("stop questions", () => {
    expect(stopMenu({ workouts: true, meals: true }).map((m) => m.label)).toEqual(["Stop workouts", "Stop meals"]);
    expect(stopMenu({ workouts: false, meals: true }).map((m) => m.label)).toEqual(["Stop meals"]);
    expect(stopConfirm("workouts", { workouts: true, meals: true })).toEqual({
      title: "Stop your workouts?", body: "They'll come off your feed and your week. Your meals stay the same, and the workouts you've done stay in your history.", action: "Stop workouts", cancel: "Keep them",
    });
    expect(stopConfirm("workouts", { workouts: true, meals: false }).body).toBe("They'll come off your feed and your week. The workouts you've done stay in your history.");
    expect(stopConfirm("meals", { workouts: true, meals: true }).body).toBe("They'll come off your feed and your week. Your workouts stay the same.");
    expect(stopConfirm("meals", { workouts: false, meals: true }).body).toBe("They'll come off your feed and your week.");
    expect(afterStop("workouts", { workouts: true, meals: true })).toBe("week");
    expect(afterStop("meals", { workouts: false, meals: true })).toBe("home");
  });
});

describe("photos", () => {
  it("the face lands clear of the text and the photo never leaves a gap at the top or the right", async () => {
    const { placePhoto, PHOTO_FACE } = await import("@/lib/week-plan");
    for (const name of Object.keys(PHOTO_FACE)) {
      const p = placePhoto(name, { height: 300, atX: 0.42, atY: 46 });
      expect(p.left).toMatch(/^max\(calc\(42% - \d+px\), calc\(100% - \d+px\)\)$/);
      expect(Number.parseInt(p.top, 10)).toBeLessThanOrEqual(0);
      expect(p.width).toBeGreaterThan(200);
    }
  });
});

describe("fix pass", () => {
  it("the band puts the face between the text and the pill; the chest hero sits lower so it shows the person", async () => {
    const { photoOf } = await import("@/lib/week-view");
    const { PHOTO_FACE, placePhoto } = await import("@/lib/week-plan");
    expect(PHOTO_FACE["chest"]).toEqual([0.2, 0.58]);
    for (const name of Object.keys(PHOTO_FACE)) {
      const tall = ["upper", "pull", "legs", "ham", "full", "push", "chest"].includes(name);
      const p = photoOf(name)!;
      expect(p.band).toEqual(placePhoto(name, { height: tall ? 300 : 230, atX: 0.42, atY: 46 }));
      expect(p.hero).toEqual(placePhoto(name, { height: tall ? 440 : 360, atX: 0.68, atY: name === "chest" ? 108 : 72 }));
    }
    // 0.58 of 440px is 255px down; 108px from the top leaves it 147px above the box.
    expect(photoOf("chest")!.hero.top).toBe("-147px");
  });

  it("today's finished workout is the part from the history, whatever the split or days are now", () => {
    const today = "2026-12-22"; // Tuesday
    const done = (s: SavedSplit) => { const d = partForDate(s, today); return d && !d.rest ? d.part : null; };
    // Upper Lower, Lower done today, then five days: Upper stays next at the first spot, where "the one before" is Upper.
    const five: SavedSplit = { split: "ul", days: [1, 2, 3, 4, 0], startsOn: today, position: 0, lastDoneOn: today };
    expect(done(five)).toBe("Upper");
    expect(done({ ...five, lastDonePart: "Lower" })).toBe("Lower");
    // Upper done today, then Push Pull Legs: never "Legs".
    const ppl: SavedSplit = { split: "ppl", days: [2, 4, 0], startsOn: today, position: 0, lastDoneOn: today, lastDonePart: "Upper" };
    expect(done({ ...ppl, lastDonePart: null })).toBe("Legs");
    expect(partForDate(ppl, today)).toEqual({ rest: false, part: "Upper", abs: false, calves: false, calfSets: 0 });
    // The days after it follow the new split, and a rest day they trained on shows it too.
    expect(partForDate(ppl, "2026-12-23")).toMatchObject({ part: "Push" });
    expect(done({ ...ppl, days: [2, 4, 0].filter((d) => d !== 1) })).toBe("Upper");
    // Nothing changed: the history and the position agree, extras included.
    const same: SavedSplit = { split: "ul", days: [0, 1, 3, 4], startsOn: "2026-12-21", position: 2, lastDoneOn: today };
    expect(partForDate({ ...same, lastDonePart: "Lower" }, today)).toEqual(partForDate(same, today));
  });

  it("a week that hasn't started says what is planned", async () => {
    const { weekHeader } = await import("@/lib/week-view");
    const src = source({ today: "2026-12-09", trainingDays: [0, 1, 3, 4] });
    const next = weekDays(src, "2026-12-14");
    expect(weekProgress(next, true).line).toBe("4 workouts planned");
    expect(weekProgress(weekDays(source({ today: "2026-12-09", trainingDays: [2] }), "2026-12-14"), true).line).toBe("1 workout planned");
    const days = (list: typeof next) => list.map((d, i) => ({ ...d, weekday: i, meals: [], mealRef: null, nextAfter: null })) as never;
    expect(weekHeader({ weekStart: "2026-12-14", today: "2026-12-09", workouts: "split", days: days(next) })).toMatchObject({ count: "4 workouts planned", segments: [false, false, false, false] });
    // This week and past weeks keep the count.
    expect(weekHeader({ weekStart: "2026-12-07", today: "2026-12-09", workouts: "split", days: days(weekDays(src, "2026-12-07")) }).count).toMatch(/^\d of 4 workouts done$/);
    expect(weekHeader({ weekStart: "2026-11-30", today: "2026-12-09", workouts: "split", days: days(weekDays(src, "2026-11-30")) }).count).toMatch(/ of \d workouts? done$/);
  });

  it("a meals-only day is named by its meals", async () => {
    const { mealsTitle } = await import("@/lib/week-plan");
    const m = (mains: number, snacks: number) => [...Array.from({ length: mains }, () => ({ snack: false })), ...Array.from({ length: snacks }, () => ({ snack: true }))];
    expect(mealsTitle(m(3, 0))).toBe("3 meals");
    expect(mealsTitle(m(3, 1))).toBe("3 meals, 1 snack");
    expect(mealsTitle(m(3, 2))).toBe("3 meals, 2 snacks");
    expect(mealsTitle(m(1, 0))).toBe("1 meal");
    expect(mealsTitle(m(0, 2))).toBe("2 snacks");
    expect(mealsTitle([])).toBeNull();
  });

  it("training days on a ready-made plan open only the days screen", () => {
    const a: SetupAnswers = { ...EMPTY_SETUP_ANSWERS, want: "work", goal: "muscle", experience: "regular", equipment: ["gym"], days: [0, 1, 2], split: "ul" };
    const o = { teen: false, mealsOn: true };
    expect(changeSteps("days", a, o)).toEqual(["days", "split"]);
    expect(changeSteps("days", a, o, true)).toEqual(["days"]);
    expect(changeSteps("goal", a, o, true)).toEqual(["goal", "experience", "equipment"]);
  });
});
