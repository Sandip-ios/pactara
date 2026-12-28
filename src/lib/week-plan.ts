/**
 * The "Your week" page (/my-week): which week can be shown, what each day
 * holds (done, missed and moved, today, coming up, rest), how the meals are
 * laid out, and every line of text. Pure: no React, no I/O.
 * Weekdays are 0 = Monday … 6 = Sunday.
 */
import { addDays, daysBetween, mondayOf } from "@/lib/meal-plans/plan-view";
import type { MealSlot } from "@/lib/meal-plans/types";
import { DAY_NAMES, DAY_SHORT, EQUIPMENT_OPTIONS, GOAL_OPTIONS, PART_PHOTO, dietLabel, extrasLine, photoX, type SetupAnswers, type SetupOptions, type SetupQuestion } from "@/lib/plan-setup-flow";
import { isSplitGoal } from "@/lib/plan-setup";
import { isSplitOffered, splitLabel, splitWeekday, type SplitPart } from "@/lib/training-split";
import type { PlanGoal } from "@/lib/workout-plans";

/* ---------------------------------- weeks ---------------------------------- */

export const WEEKS_AHEAD = 4;
export const weekStartOf = (date: string) => mondayOf(date);
export const weekDates = (weekStart: string) => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));

/**
 * The first and last week (their Mondays) that can be opened. Back stops at
 * the week they started (the earliest start); forward stops at the later end
 * of their plans, never more than four weeks ahead. `null` in `ends` is a plan
 * with no end (a split, or a meal plan that repeats).
 */
export function weekLimits(i: { today: string; starts: readonly (string | null | undefined)[]; ends: readonly (string | null | undefined)[] }): { first: string; last: string } {
  const now = weekStartOf(i.today);
  const starts = i.starts.filter((s): s is string => !!s);
  const first = starts.length ? weekStartOf(starts.reduce((a, b) => (a < b ? a : b))) : now;
  const cap = addDays(now, WEEKS_AHEAD * 7);
  const open = i.ends.length === 0 || i.ends.some((e) => !e);
  const end = open ? cap : weekStartOf((i.ends as string[]).reduce((a, b) => (a > b ? a : b)));
  const last = end > cap ? cap : end < now ? now : end;
  return { first: first > now ? now : first, last };
}
/** A week asked for outside the limits lands on the nearest one that can be shown. */
export function clampWeek(weekStart: string, limits: { first: string; last: string }): string {
  const w = weekStartOf(weekStart);
  return w < limits.first ? limits.first : w > limits.last ? limits.last : w;
}
export const weekNav = (weekStart: string, limits: { first: string; last: string }) => ({
  prev: weekStart > limits.first ? addDays(weekStart, -7) : null,
  next: weekStart < limits.last ? addDays(weekStart, 7) : null,
});

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthDay = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1] ?? ""} ${Number(date.slice(8, 10))}`;
/** "Dec 28 to Jan 3". In the week they started it begins on their first day: "Dec 25 to Dec 27" (one day alone: "Dec 27"). */
export function weekRangeLabel(weekStart: string, first: string = weekStart): string {
  const end = addDays(weekStart, 6);
  const from = first > weekStart && first <= end ? first : weekStart;
  return from === end ? monthDay(end) : `${monthDay(from)} to ${monthDay(end)}`;
}

/**
 * A stretch of time the member had a ready-made plan, a split or meals:
 * `from` is the day they really started it, `to` the day it ended (null while
 * it is still running).
 */
export type WeekSpan = { from: string; to: string | null };
/**
 * The first day a week shows. Every week is Monday to Sunday, except the week
 * they started in: that one begins on the day they started, so no days from
 * before their plan existed are drawn as rest days.
 *  - Anything they already had going into the week (even something they have
 *    since changed or ended) keeps the whole week.
 *  - Otherwise the week begins on the earliest thing that happened in it: a
 *    start, or a finished workout or ticked meal from before the start, which
 *    always shows, and every day after it with it.
 */
export function firstShownDay(weekStart: string, i: { spans: readonly WeekSpan[]; finished: readonly string[] }): string {
  const end = addDays(weekStart, 6);
  if (i.spans.some((s) => s.from < weekStart && (s.to === null || s.to >= weekStart))) return weekStart;
  const inWeek = [...i.spans.map((s) => s.from), ...i.finished].filter((d) => d >= weekStart && d <= end);
  return inWeek.length ? inWeek.reduce((a, b) => (a < b ? a : b)) : weekStart;
}
/**
 * The day meals really started. The stored start is always that week's Monday
 * (it places them in the plan), so the real day is when the row was written,
 * as long as that is inside the same week; anything else can't be told apart
 * and keeps the Monday.
 */
export function mealRealStart(startedOn: string, writtenOn: string | null): string {
  return writtenOn && writtenOn > startedOn && writtenOn <= addDays(startedOn, 6) ? writtenOn : startedOn;
}
export const dayOfMonth = (date: string) => Number(date.slice(8, 10));

/* ----------------------------------- days ----------------------------------- */

export type WeekSlot<T> =
  | { kind: "rest" }
  | {
      kind: "workout";
      /** checked = they checked in that day without it counting as the split's workout: never "missed". */
      status: "done" | "missed" | "today" | "upcoming" | "checked";
      item: T | null;
      /** Missed in the week that is still running: the date its workout landed (or will land) on. */
      movedTo: string | null;
      /** Today's workout carried over from this missed day. */
      movedFrom: string | null;
    };
export type WeekDay<T> = { date: string; weekday: number; slot: WeekSlot<T> };

export type WeekSource<T> = {
  today: string;
  /** Missed days count from here. */
  startsOn: string;
  /** Training weekdays. */
  trainingDays: readonly number[];
  /** Finished workouts by local date. */
  done: ReadonlyMap<string, T>;
  /** Dates with a check-in. */
  active: ReadonlySet<string>;
  /** The i-th workout still to do (0 = the next one); null when the plan is over. */
  upcoming: (i: number) => T | null;
};

/** Where the workouts still to do land from today on: each open training day takes the next one. */
export function landingDates<T>(src: WeekSource<T>, until: string): Map<string, T> {
  const out = new Map<string, T>();
  const days = new Set(src.trainingDays);
  let i = 0;
  for (let d = src.today; d <= until; d = addDays(d, 1)) {
    if (src.done.has(d) || d < src.startsOn || !days.has(splitWeekday(d))) continue;
    const item = src.upcoming(i);
    if (item == null) break;
    out.set(d, item);
    i += 1;
  }
  return out;
}

/** The next workout still to do and the date it lands on (today when today is an open training day). */
export function nextWorkout<T>(src: WeekSource<T>): { date: string; item: T } | null {
  const first = landingDates(src, addDays(src.today, 7)).entries().next();
  return first.done ? null : { date: first.value[0], item: first.value[1] };
}

const isMissed = <T,>(src: WeekSource<T>, d: string) =>
  d < src.today && d >= src.startsOn && src.trainingDays.includes(splitWeekday(d)) && !src.done.has(d) && !src.active.has(d);

/** The first missed day of the run right before today (within the last six days, nothing finished in between). */
export function movedFromDate<T>(src: WeekSource<T>): string | null {
  let from: string | null = null;
  for (let n = 1; n <= 6; n++) {
    const d = addDays(src.today, -n);
    if (src.done.has(d)) break;
    if (isMissed(src, d)) from = d;
  }
  return from;
}

/**
 * Monday to Sunday of one week. Past days show what really happened: a
 * finished workout, or "missed" for a training day with no workout and no
 * check-in. A missed workout is the one that was due and carries over to the
 * next training day; every missed day of the same run points at the same day.
 * Days from today on take the workouts still to do, in order.
 */
export function weekDays<T>(src: WeekSource<T>, weekStart: string): WeekDay<T>[] {
  const dates = weekDates(weekStart);
  const weekEnd = dates[6]!;
  const thisWeek = weekStartOf(src.today);
  const landing = landingDates(src, weekEnd > addDays(src.today, 7) ? weekEnd : addDays(src.today, 7));
  const firstLanding = landing.keys().next();
  const landsOn = firstLanding.done ? null : firstLanding.value;
  const doneDates = [...src.done.keys()].sort();
  const from = movedFromDate(src);

  return dates.map((date): WeekDay<T> => {
    const weekday = splitWeekday(date);
    const done = src.done.get(date);
    if (done !== undefined) return { date, weekday, slot: { kind: "workout", status: "done", item: done, movedTo: null, movedFrom: date === src.today ? from : null } };
    if (date >= src.today) {
      const item = landing.get(date);
      if (item === undefined) return { date, weekday, slot: { kind: "rest" } };
      return { date, weekday, slot: { kind: "workout", status: date === src.today ? "today" : "upcoming", item, movedTo: null, movedFrom: date === src.today ? from : null } };
    }
    if (date < src.startsOn || !src.trainingDays.includes(weekday)) return { date, weekday, slot: { kind: "rest" } };
    if (src.active.has(date)) return { date, weekday, slot: { kind: "workout", status: "checked", item: null, movedTo: null, movedFrom: null } };
    // Missed: the workout that was due is the next one they finished, or the one still waiting.
    const later = doneDates.find((d) => d > date);
    const item = later ? src.done.get(later) ?? null : src.upcoming(0);
    const target = later ?? landsOn;
    return { date, weekday, slot: { kind: "workout", status: "missed", item, movedTo: weekStartOf(date) === thisWeek ? target : null, movedFrom: null } };
  });
}

/** "1 of 4 workouts done" and the segments: one per planned workout of the week, finished ones filled. */
export function weekProgress<T>(days: readonly WeekDay<T>[], notStarted = false): { done: number; total: number; line: string | null } {
  let done = 0;
  let total = 0;
  for (const d of days) {
    if (d.slot.kind !== "workout") continue;
    total += 1;
    if (d.slot.status === "done" || d.slot.status === "checked") done += 1;
  }
  const noun = total === 1 ? "workout" : "workouts";
  // A week that hasn't started has nothing to be behind on.
  return { done, total, line: !total ? null : notStarted ? `${total} ${noun} planned` : `${done} of ${total} ${noun} done` };
}

/** How many meals these dishes are, snacks aside: the dishes, or the meals they are grouped in. */
export const mealCount = (meals: readonly { snack: boolean; grouped?: boolean | undefined; label?: string }[]): number =>
  meals.some((m) => m.grouped) ? new Set(meals.map((m) => m.label)).size : meals.filter((m) => !m.snack).length;
/** A meals-only day's name on its row and its open card: "3 meals, 1 snack". Null when nothing is planned that day. */
export function mealsTitle(meals: readonly { snack: boolean; grouped?: boolean | undefined; label?: string }[]): string | null {
  const snacks = meals.filter((m) => m.snack).length;
  const mains = mealCount(meals);
  const parts = [mains ? `${mains} ${mains === 1 ? "meal" : "meals"}` : null, snacks ? `${snacks} ${snacks === 1 ? "snack" : "snacks"}` : null].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/** The day that is open when the page shows a week: today in this week, nothing in any other. */
export const defaultOpenDay = (weekStart: string, today: string) => (weekStartOf(today) === weekStart ? today : null);

/* ---------------------------------- photos ---------------------------------- */

/** A part trained twice in a week gets a different photo the second time. */
export const PART_PHOTOS: Record<SplitPart, string[]> = {
  "Full Body": ["full", "strong", "muscle"], Upper: ["upper", "pull"], Lower: ["legs", "ham"], Legs: ["legs", "ham"], Quads: ["legs", "glutes"], Hamstrings: ["ham", "glutes"],
  Glutes: ["glutes", "ham"], Push: ["push", "chest"], Pull: ["pull", "upper"], "Chest & Back": ["chest", "pull"], "Shoulders & Arms": ["push", "muscle"],
  "Chest & Triceps": ["chest", "push"], "Back & Biceps": ["pull", "upper"], Chest: ["chest", "push"], Back: ["pull", "upper"], Shoulders: ["push", "muscle"],
  Arms: ["muscle", "strong"], Mobility: ["mob"],
};
/** One photo per part of the week, in order. */
export function weekPartPhotos(parts: readonly (SplitPart | null)[]): (string | null)[] {
  const seen = new Map<SplitPart, number>();
  return parts.map((part) => {
    if (!part) return null;
    const n = seen.get(part) ?? 0;
    seen.set(part, n + 1);
    const list = PART_PHOTOS[part];
    return list[n % list.length] ?? PART_PHOTO[part];
  });
}
/** Where the face is in each photo (0 to 1 from the left and from the top), so it can be placed clear of the text. */
export const PHOTO_FACE: Record<string, [number, number]> = {
  upper: [0.18, 0.2], pull: [0.6, 0.33], legs: [0.4, 0.3], ham: [0.35, 0.27], full: [0.45, 0.17], push: [0.5, 0.35], chest: [0.2, 0.58],
  strong: [0.65, 0.18], muscle: [0.63, 0.28], glutes: [0.72, 0.18], mob: [0.68, 0.45], run: [0.6, 0.18], fat: [0.72, 0.2], move: [0.67, 0.15],
};
/** Width over height of the photo files: the tall studio shots, and the wide ones. */
const TALL_PHOTOS = new Set(["upper", "pull", "legs", "ham", "full", "push", "chest"]);
export const photoRatio = (name: string) => (TALL_PHOTOS.has(name) ? 1000 / 1325 : 1300 / 867);
export type PlacedPhoto = { width: number; height: number; left: string; top: string };
/**
 * Draws a photo `height` px tall inside a box so the face lands at `atX` of the
 * box's width and `atY` px from its top, never leaving a gap at the top or the
 * right edge (the left edge fades out and the bottom is covered).
 */
export function placePhoto(name: string, o: { height: number; atX: number; atY: number }): PlacedPhoto {
  const [fx, fy] = PHOTO_FACE[name] ?? [photoX(name) / 100, 0.2];
  const width = Math.round(o.height * photoRatio(name));
  return { width, height: o.height, left: `max(calc(${Math.round(o.atX * 100)}% - ${Math.round(fx * width)}px), calc(100% - ${width}px))`, top: `${Math.min(0, Math.round(o.atY - fy * o.height))}px` };
}

/* ----------------------------------- text ----------------------------------- */

const nb = (s: string) => s.replace(/ /g, "\u00A0");
const dots = (parts: readonly (string | null | undefined | false)[]) => parts.filter((p): p is string => !!p).map(nb).join(" · ");
export const mealsCount = (mains: number) => (mains <= 0 ? null : mains === 1 ? "1 meal" : `${mains} meals`);
export const minutesLabel = (m: number | string | null | undefined) => (m == null || m === "" ? null : /^\d+$/.test(String(m)) ? `${m} min` : String(m));

/** The line under a closed day: "60 min · 3 meals", "Moved to Thursday" for a missed day, the real minutes once done. */
export function closedLine(i: { status: "done" | "missed" | "today" | "upcoming" | "checked"; minutes: number | string | null; doneMinutes: number | null; movedTo: string | null; mains: number }): string {
  if (i.status === "missed") return i.movedTo ? `Moved to ${DAY_NAMES[splitWeekday(i.movedTo)] ?? ""}` : "";
  const minutes = i.status === "done" || i.status === "checked" ? (i.doneMinutes ? `${i.doneMinutes} min` : i.status === "done" ? minutesLabel(i.minutes) : null) : minutesLabel(i.minutes);
  return dots([minutes, mealsCount(i.mains)]);
}
/** "Today", "Today · moved from Tuesday", or "Friday 1". */
export function heroEyebrow(i: { date: string; today: string; movedFrom: string | null }): string {
  if (i.date !== i.today) return `${DAY_NAMES[splitWeekday(i.date)] ?? ""} ${dayOfMonth(i.date)}`;
  return i.movedFrom ? `Today · moved from ${DAY_NAMES[splitWeekday(i.movedFrom)] ?? ""}` : "Today";
}
/** "With calves · 8 exercises · 60 min". */
export function heroLine(i: { abs?: boolean | undefined; calves?: boolean | undefined; exercises: number | null; minutes: number | string | null }): string {
  return dots([extrasLine(!!i.abs, !!i.calves, "With"), i.exercises ? `${i.exercises} ${i.exercises === 1 ? "exercise" : "exercises"}` : null, minutesLabel(i.minutes)]);
}
export type HeroButton = { label: "Start" | "Resume" | "See workout"; tone: "purple" | "glass"; action: "start" | "resume" | "view" };
/** Start for today, Resume while a workout is running, See workout for any other day and for today once done. */
export function heroButton(i: { isToday: boolean; done: boolean; running: boolean }): HeroButton {
  if (i.isToday && !i.done && i.running) return { label: "Resume", tone: "purple", action: "resume" };
  if (i.isToday && !i.done) return { label: "Start", tone: "purple", action: "start" };
  return { label: "See workout", tone: "glass", action: "view" };
}
/** "Next: Upper, tomorrow": tomorrow only when it really is the day after today, otherwise the weekday. */
export function nextLine(title: string, date: string, today: string): string {
  const offset = daysBetween(today, date);
  return `Next: ${title}, ${offset === 0 ? "today" : offset === 1 ? "tomorrow" : DAY_NAMES[splitWeekday(date)] ?? ""}`;
}
export const TRAIN_TODAY = { title: "Feel like training?", line: (title: string) => `Do ${title} today and it counts.`, button: "Start" } as const;
/** "4 × 8 to 10" under an exercise. */
export function doseText(d: { sets: number; reps?: string | null | undefined; seconds?: number | null | undefined }): string {
  if (d.seconds) return `${d.sets} × ${d.seconds} sec`;
  const reps = (d.reps ?? "").trim().replace(/\s*[-–]\s*/, " to ");
  return reps ? `${d.sets} × ${reps}` : `${d.sets} ${d.sets === 1 ? "set" : "sets"}`;
}

/* ----------------------------------- meals ----------------------------------- */

export type WeekMeal = { /** 2 or 3 meals a day: this dish is one of several at the meal in `label`. */ grouped?: boolean | undefined; key: string; slot: MealSlot | null; label: string; name: string; photo: string | null; recipeSlug: string | null; eaten: boolean; snack: boolean };
export type MealGrid = "none" | "wide" | "two" | "three" | "four" | "list";
export type MealLayout = {
  grid: MealGrid;
  /** Main meals shown before "Show N more". */
  mains: number;
  mainsMore: number;
  snacks: number;
  snacksMore: number;
};
/** A list is cut only when at least two rows would be hidden. */
const cut = (count: number, show: number) => (count - show >= 2 ? { shown: show, more: count - show } : { shown: count, more: 0 });
/**
 * 1 meal: one wide photo. 2: side by side. 3: three squares. 4: two rows of
 * two. 5 or more: a list (the first 6, then "Show N more"). Snacks are always
 * slim rows under the meals (the first 3, then "Show N more").
 */
export function mealLayout(mains: number, snacks: number): MealLayout {
  const m = Math.max(0, Math.floor(mains));
  const s = Math.max(0, Math.floor(snacks));
  const grid: MealGrid = m === 0 ? "none" : m === 1 ? "wide" : m === 2 ? "two" : m === 3 ? "three" : m === 4 ? "four" : "list";
  const main = grid === "list" ? cut(m, 6) : { shown: m, more: 0 };
  const snack = cut(s, 3);
  return { grid, mains: main.shown, mainsMore: main.more, snacks: snack.shown, snacksMore: snack.more };
}
export const showMoreLabel = (n: number) => `Show ${n} more`;
/** Up to three plates on a closed rest day: the main meals first. */
export const restPlates = (meals: readonly WeekMeal[]) => [...meals.filter((m) => !m.snack), ...meals.filter((m) => m.snack)].filter((m) => m.photo).slice(0, 3).map((m) => m.photo!);

/* -------------------------------- change plan -------------------------------- */

export type ChangeKey = "days" | "split" | "goal" | "meals" | "add-work" | "add-meals";
export type ChangeRow = { key: ChangeKey; title: string; value: string };
export const CHANGE_SHEET = { title: "What do you want to change?", startOver: "Start over", updated: "Plan updated" } as const;

const lower = (s: string) => s.toLowerCase();
/** "Classic, no peanuts": the diet, then what they avoid. */
export function mealsValue(a: Pick<SetupAnswers, "diet" | "avoid" | "dislikes">): string {
  const avoid = [...a.avoid.filter((v) => v !== "None"), ...a.dislikes].map((v) => (/^no /i.test(v) || /^(halal|kosher)$/i.test(v) ? lower(v) : `no ${lower(v)}`));
  return [dietLabel(a.diet), ...avoid].filter(Boolean).join(", ");
}
/** "Build muscle, full gym". */
export function goalValue(a: Pick<SetupAnswers, "goal" | "equipment">): string {
  const goal = GOAL_OPTIONS.find((g) => g.value === a.goal)?.label ?? "";
  const gear = a.equipment.map((e) => lower(EQUIPMENT_OPTIONS.find((o) => o.value === e)?.label ?? "")).filter(Boolean).join(", ");
  return [goal, gear].filter(Boolean).join(", ");
}
export const daysValue = (days: readonly number[]) => [...days].sort((a, b) => a - b).map((d) => DAY_SHORT[d] ?? "").filter(Boolean).join(", ");

/** The rows of the Change plan sheet: one per thing they have, or "Add …" for the part they don't. */
export function changeRows(i: { answers: SetupAnswers; workouts: "split" | "plan" | null; meals: boolean; mealsOn: boolean }): ChangeRow[] {
  const rows: ChangeRow[] = [];
  if (i.workouts) {
    rows.push({ key: "days", title: "Training days", value: daysValue(i.answers.days) });
    if (i.workouts === "split" && i.answers.split) rows.push({ key: "split", title: "Workout split", value: splitLabel(i.answers.split) });
    rows.push({ key: "goal", title: "Goal and equipment", value: goalValue(i.answers) });
  } else rows.push({ key: "add-work", title: "Add workouts", value: "Know what to train each day" });
  if (i.meals) rows.push({ key: "meals", title: "Meals", value: mealsValue(i.answers) });
  else if (i.mealsOn) rows.push({ key: "add-meals", title: "Add meals", value: "Know what to eat for your goal" });
  return rows;
}

/** The screens one row opens, in order. The split screen follows the days only when the current split no longer fits. */
export function changeSteps(key: ChangeKey, a: SetupAnswers, o: SetupOptions, readyPlan = false): SetupQuestion[] {
  // On a ready-made plan "Training days" only moves the days: no other question, no other plan.
  if (key === "days" && readyPlan) return ["days"];
  const splitGoal = !!a.goal && isSplitGoal(a.goal);
  const needsSplit = splitGoal && (!a.split || !isSplitOffered(a.split, a.days.length));
  switch (key) {
    case "days": return needsSplit && a.days.length ? ["days", "split"] : ["days"];
    case "split": return ["split"];
    case "goal": return ["goal", "experience", "equipment"];
    case "meals": return ["diet", "avoid", "rhythm"];
    case "add-work": return splitGoal ? ["goal", "experience", "equipment", "days", "split"] : ["goal", "experience", "equipment", "days"];
    case "add-meals": return ["diet", "avoid", "rhythm"];
  }
  void o;
}
/**
 * Questions the part being saved needs but the member never answered (someone
 * who started a plan from its page has no experience or equipment saved):
 * asked first, once, before the row's own screens.
 */
export function missingBasics(a: SetupAnswers, saves: "work" | "meals"): SetupQuestion[] {
  const out: SetupQuestion[] = [];
  if (!a.goal) out.push("goal");
  if (saves === "work" && !a.experience) out.push("experience");
  if (saves === "work" && !a.equipment.length) out.push("equipment");
  return out;
}
/** Which part a row saves: changing meals never touches workouts and the other way round. */
export const changeSaves = (key: ChangeKey): "work" | "meals" => (key === "meals" || key === "add-meals" ? "meals" : "work");

export type StopKind = "workouts" | "meals";
export const stopMenu = (has: { workouts: boolean; meals: boolean }): { kind: StopKind; label: string }[] => [
  ...(has.workouts ? [{ kind: "workouts" as const, label: "Stop workouts" }] : []),
  ...(has.meals ? [{ kind: "meals" as const, label: "Stop meals" }] : []),
];
/** The question before stopping; the sentence about the other part is left out when they don't have it. */
export function stopConfirm(kind: StopKind, has: { workouts: boolean; meals: boolean }): { title: string; body: string; action: string; cancel: string } {
  if (kind === "workouts") {
    return {
      title: "Stop your workouts?",
      body: has.meals ? "They'll come off your feed and your week. Your meals stay the same, and the workouts you've done stay in your history." : "They'll come off your feed and your week. The workouts you've done stay in your history.",
      action: "Stop workouts", cancel: "Keep them",
    };
  }
  return {
    title: "Stop your meals?",
    body: has.workouts ? "They'll come off your feed and your week. Your workouts stay the same." : "They'll come off your feed and your week.",
    action: "Stop meals", cancel: "Keep them",
  };
}
/** After stopping: stay on the week with what is left, or go Home when nothing is. */
export const afterStop = (kind: StopKind, has: { workouts: boolean; meals: boolean }): "week" | "home" =>
  (kind === "workouts" ? has.meals : has.workouts) ? "week" : "home";

export const WEEK_ERROR = { line: "Couldn't load your week.", button: "Try again" } as const;
export const HOME_WEEK_LINK = { title: "Today", link: "See my week" } as const;
export type { PlanGoal };
