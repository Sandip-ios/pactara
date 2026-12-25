/**
 * The last screen of the plan setup: the seven days from today, drawn with
 * the Your week page's own day rows. Which days show, which one is open, the
 * header lines, and the week the save's own reply gives when the real week
 * can't be loaded. Pure: no React, no I/O.
 */
import { addDays } from "@/lib/meal-plans/plan-view";
import { SLOT_LABEL, type SetupAnswers } from "@/lib/plan-setup-flow";
import type { SetupMealPlan, SetupWorkout } from "@/lib/plan-setup.server";
import { splitWeekday, trainingOrder } from "@/lib/training-split";
import { weekStartOf, type WeekMeal } from "@/lib/week-plan";
import type { WeekData, WeekDayData, WeekDayView, WeekItem } from "@/lib/week-view";

export type SetupSaved = { workout: SetupWorkout | null; mealPlan: SetupMealPlan | null };

export const payoffDates = (today: string) => Array.from({ length: 7 }, (_, i) => addDays(today, i));
/** The calendar weeks (their Mondays) the seven days fall in: one when today is a Monday, otherwise two. */
export function payoffWeeks(today: string): string[] {
  const first = weekStartOf(today);
  const last = weekStartOf(addDays(today, 6));
  return first === last ? [first] : [first, last];
}

/** Today and the six days after it, in date order, out of the loaded weeks' days. */
export function nextSevenDays(views: readonly WeekDayView[], today: string): WeekDayView[] {
  const last = addDays(today, 6);
  const seen = new Set<string>();
  return views
    .filter((d) => d.date >= today && d.date <= last && !seen.has(d.date) && !!seen.add(d.date))
    .sort((a, b) => (a.date < b.date ? -1 : 1));
}

/**
 * The one day drawn open: today when it has a workout (or, without workouts,
 * its meals); on a rest day the first workout after it, so today stays a
 * closed row. Null when nothing can be opened.
 */
export function payoffOpenDay(days: readonly WeekDayView[]): string | null {
  const today = days.find((d) => d.isToday);
  if (today && (today.kind === "workout" || (today.kind === "meals" && today.meals.length > 0))) return today.date;
  return days.find((d) => d.kind === "workout")?.date ?? null;
}

export const payoffTitle = (firstName: string) => (firstName.trim() ? `Here's your plan, ${firstName.trim()}` : "Here's your plan");
/** How many workouts a week they set up; null without workouts. */
export const savedWorkoutCount = (workout: SetupWorkout | null) => (!workout ? null : workout.kind === "split" ? workout.days.length : workout.trainingDays.length);
/** The line under the title. */
export function payoffLine(i: { workouts: number | null; meals: boolean }): string {
  const work = i.workouts ? `${i.workouts} ${i.workouts === 1 ? "workout" : "workouts"} a week` : null;
  if (work && i.meals) return `${work} and meals for every day`;
  if (work) return work;
  return i.meals ? "Meals for every day, starting today" : "Your answers are saved";
}

export type PayoffNote = { key: "meals" | "workouts" | "no-meals"; eyebrow: string | null; title: string | null; text: string };
/** What the setup saved but couldn't plan, in the old screen's words. */
export function payoffNotes(saved: { workout: unknown; mealPlan: unknown }, want: "both" | "work" | "meals"): PayoffNote[] {
  const notes: PayoffNote[] = [];
  if (want !== "meals" && !saved.workout) notes.push({ key: "workouts", eyebrow: "Your answers are saved", title: "Workouts", text: "We couldn't pick a ready-made plan for you yet. You can choose one in Discover any time." });
  if (want !== "work" && !saved.mealPlan) {
    if (saved.workout) notes.push({ key: "no-meals", eyebrow: null, title: null, text: "No meals yet: we don't have a plan that's safe for everything you avoid." });
    else notes.push({ key: "meals", eyebrow: "Your answers are saved", title: "Meals", text: "We don't have a plan that's safe for everything you avoid yet. You can add your own meals any time." });
  }
  return notes;
}

/**
 * The seven days from today out of the save's own reply, for when the real
 * week can't be loaded: workout names and rest days, today's meal names, no
 * exercises and no photos of meals.
 */
export function savedWeek(saved: SetupSaved, answers: Pick<SetupAnswers, "goal">, today: string): WeekData {
  const w = saved.workout;
  const start = splitWeekday(today);
  const order = w?.kind === "plan" ? trainingOrder(w.trainingDays, start) : [];
  const itemOn = (weekday: number): WeekItem | null => {
    if (!w) return null;
    if (w.kind === "split") {
      const d = w.week[weekday];
      return d && !d.rest ? { kind: "split", part: d.part, abs: d.abs, calves: d.calves, calfSets: d.calfSets, doneMinutes: null } : null;
    }
    const i = order.indexOf(weekday);
    const day = i >= 0 && w.days.length ? w.days[i % w.days.length] : undefined;
    return day ? { kind: "plan", title: day.title, week: 1, day: day.dayNumber, minutes: day.minutes, moves: [], doneMinutes: null } : null;
  };
  const meals: WeekMeal[] = (saved.mealPlan?.today ?? []).map((m, i) => ({ key: `${today}-${m.slot}-${i}`, slot: m.slot, label: SLOT_LABEL[m.slot], name: m.name, photo: null, recipeSlug: null, eaten: false, snack: m.slot.startsWith("snack") }));
  const items = payoffDates(today).map((date) => ({ date, item: itemOn(splitWeekday(date)) }));
  const days: WeekDayData[] = items.map(({ date, item }, i) => {
    const after = item ? undefined : items.slice(i + 1).find((d) => d.item);
    return {
      date, weekday: splitWeekday(date),
      slot: item ? { kind: "workout", status: date === today ? "today" : "upcoming", item, movedTo: null, movedFrom: null } : { kind: "rest" },
      meals: date === today ? meals : [], mealRef: null,
      nextAfter: after?.item ? { date: after.date, item: after.item } : null,
    };
  });
  const first = items.find((d) => d.item);
  return {
    today, weekStart: today, workouts: w ? w.kind : null, hasMeals: !!saved.mealPlan,
    minutes: w?.kind === "split" ? w.minutes : null, planGoal: w?.kind === "plan" ? answers.goal : null,
    days, next: first?.item ? { date: first.date, item: first.item } : null, trainedToday: false,
  };
}
