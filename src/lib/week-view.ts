/**
 * What the "Your week" page draws for each day, from the week the server
 * loaded (or the sample's made-up one). Pure: the screen only draws these.
 */
import { DAY_NAMES, GOAL_PHOTO, PART_PHOTO, photoUrl } from "@/lib/plan-setup-flow";
import type { SplitPart } from "@/lib/training-split";
import {
  mealCount,
  closedLine, dayOfMonth, mealsTitle, heroButton, heroEyebrow, heroLine, nextLine, PHOTO_FACE, photoRatio, placePhoto, restPlates, weekPartPhotos, weekProgress, weekRangeLabel, TRAIN_TODAY,
  type PlacedPhoto,
  type HeroButton, type WeekDay, type WeekMeal,
} from "@/lib/week-plan";
import { warmupCardLine, type MatchWorkout } from "@/lib/workout-match";
import type { PlanGoal } from "@/lib/workout-plans";

export type WeekItem =
  | { kind: "split"; part: SplitPart; abs: boolean; calves: boolean; calfSets: number; doneMinutes: number | null; /** The exact workout, when it was saved from the public quiz. */ stored?: MatchWorkout | undefined }
  | { kind: "plan"; title: string; week: number; day: number; minutes: string | null; moves: { exerciseId: string | null; name: string; dose: string }[]; doneMinutes: number | null };
export type WeekNext = { date: string; item: WeekItem };
export type WeekDayData = WeekDay<WeekItem> & {
  meals: WeekMeal[];
  /** The meal plan's week and day this date falls on, for the recipe links. */
  mealRef: { week: number; day: number } | null;
  /** A rest day from today on: the workout that comes after it. */
  nextAfter: WeekNext | null;
};
export type WeekData = {
  today: string;
  weekStart: string;
  /** Has workouts, a meal plan, or both. */
  workouts: "split" | "plan" | null;
  hasMeals: boolean;
  /** The length a split member's workouts are set up for. */
  minutes: number | null;
  /** A ready-made plan's goal, for its photo. */
  planGoal: PlanGoal | null;
  /** Monday to Sunday, or from their first day on in the week they started (firstShownDay). */
  days: WeekDayData[];
  /** The next workout still to do (today's on an open training day). */
  next: WeekNext | null;
  /** A workout already counted today. */
  trainedToday: boolean;
};

export type WeekExercise = { id: string | null; name: string; dose: string; image: string | null; bg: string | null };
/** One photo with where to draw it on the closed band, in the open hero and in the small square of the rest-day box. */
export type WeekPhoto = { src: string; band: PlacedPhoto; hero: PlacedPhoto; thumb: { size: string; position: string } };
/** What the screen knows about one workout beyond the server's week: its exercises and real length. */
export type BuiltWorkout = { exercises: WeekExercise[]; minutes: number | string | null; /** The warm-up moves, never among the exercises. */ warmup?: WeekExercise[] };
/** The one combined warm-up card that leads the Exercises strip: its moves' drawings and "2 moves · 5 min". */
export type WeekWarmup = { title: string; line: string; art: { image: string | null; bg: string | null; fill: boolean }[] };
const FLOOR_WARMUPS = new Set(["birddog", "superman", "catcow"]);
export function weekWarmup(moves: readonly WeekExercise[] | undefined): WeekWarmup | null {
  if (!moves?.length) return null;
  const art = moves.slice(0, 2);
  const twoDrawings = art.filter((m) => m.image).length === 2;
  return {
    title: "Warm-up", line: warmupCardLine(moves.length),
    art: art.map((m) => ({ image: m.image, bg: m.bg, fill: twoDrawings && FLOOR_WARMUPS.has(m.name.toLowerCase().replace(/[\s-]+/g, "")) })),
  };
}

export type WeekDayView = {
  date: string;
  /** "Mon", or "Today". */
  dayLabel: string;
  dayNumber: number;
  isToday: boolean;
  kind: "workout" | "rest" | "meals";
  status: "done" | "missed" | "today" | "upcoming" | "checked" | null;
  title: string;
  /** Under the title on the closed row. */
  line: string;
  photo: WeekPhoto | null;
  /** Today's closed band, when another day is open: the round play button starts it. */
  canPlay: boolean;
  /** Tapping the closed row opens it. */
  expandable: boolean;
  hero: { eyebrow: string; line: string; button: HeroButton } | null;
  /** Null hides the Exercises block. The main moves in order; "See all" and the hero line count these. */
  exercises: WeekExercise[] | null;
  /** The combined warm-up card in front of the exercises; null when the workout has no warm-up. */
  warmup: WeekWarmup | null;
  meals: WeekMeal[];
  mealRef: { week: number; day: number } | null;
  /** Plates on the closed rest row; empty shows the moon when they have no meals. */
  plates: string[];
  rest: { next: string | null; train: { title: string; line: string; button: string; photo: WeekPhoto | null } | null } | null;
  item: WeekItem | null;
  /** The workout the rest-day box starts. */
  trainItem: WeekNext | null;
};
export type WeekHeader = { range: string; count: string | null; segments: boolean[] };

export const itemTitle = (item: WeekItem) => (item.kind === "split" ? item.part : item.title);
export function photoOf(name: string | null): WeekPhoto | null {
  if (!name) return null;
  const tall = photoRatio(name) < 1;
  const [fx, fy] = PHOTO_FACE[name] ?? [0.5, 0.2];
  return {
    src: photoUrl(name),
    // The face sits between the text and the pill on the band, and above the text in the hero.
    band: placePhoto(name, { height: tall ? 300 : 230, atX: 0.42, atY: 46 }),
    hero: placePhoto(name, { height: tall ? 440 : 360, atX: 0.68, atY: name === "chest" ? 108 : 72 }),
    thumb: { size: tall ? "260%" : "380%", position: `${Math.round(fx * 100)}% ${Math.round(Math.max(0, fy - 0.06) * 100)}%` },
  };
}
const SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function weekHeader(data: Pick<WeekData, "weekStart" | "days" | "workouts" | "today">): WeekHeader {
  const p = weekProgress(data.days, data.weekStart > data.today);
  const segments: boolean[] = [];
  if (data.workouts) for (const d of data.days) if (d.slot.kind === "workout") segments.push(d.slot.status === "done" || d.slot.status === "checked");
  // Finished ones first, so the bar fills from the left.
  segments.sort((a, b) => Number(b) - Number(a));
  // The week they started in begins on their first day (the server leaves the earlier days out).
  return { range: weekRangeLabel(data.weekStart, data.days[0]?.date), count: data.workouts ? p.line : null, segments };
}

/** The week's days as the page shows them (Monday to Sunday; from their first day in the week they started). `build` gives a workout's exercises (null when it can't be built). */
export function weekDayViews(data: WeekData, o: { running: boolean; build: (date: string, item: WeekItem) => BuiltWorkout | null }): WeekDayView[] {
  const photos = data.workouts === "plan"
    ? data.days.map(() => (data.planGoal ? GOAL_PHOTO[data.planGoal] : "strong"))
    : weekPartPhotos(data.days.map((d) => (d.slot.kind === "workout" && d.slot.item?.kind === "split" ? d.slot.item.part : null)));

  return data.days.map((d, i): WeekDayView => {
    const isToday = d.date === data.today;
    const mains = mealCount(d.meals);
    const base = { date: d.date, dayLabel: isToday ? "Today" : SHORT[d.weekday] ?? "", dayNumber: dayOfMonth(d.date), isToday, meals: d.meals, mealRef: d.mealRef, plates: restPlates(d.meals) };

    if (d.slot.kind === "workout") {
      const { status, item } = d.slot;
      const built = item ? o.build(d.date, item) : null;
      const minutes = built?.minutes ?? (item?.kind === "plan" ? item.minutes : data.minutes);
      const done = status === "done" || status === "checked";
      return {
        ...base, kind: "workout", status, item, trainItem: null,
        title: item ? itemTitle(item) : "Workout",
        line: closedLine({ status, minutes, doneMinutes: item?.doneMinutes ?? null, movedTo: d.slot.movedTo, mains }),
        photo: photoOf(photos[i] ?? (item?.kind === "split" ? PART_PHOTO[item.part] : null)),
        canPlay: isToday && status === "today" && !!item, expandable: true,
        hero: {
          eyebrow: heroEyebrow({ date: d.date, today: data.today, movedFrom: d.slot.movedFrom }),
          line: heroLine({ abs: item?.kind === "split" && item.abs, calves: item?.kind === "split" && item.calves, exercises: built?.exercises.length ?? null, minutes: done && item?.doneMinutes ? item.doneMinutes : minutes }),
          button: heroButton({ isToday, done: done || status === "missed", running: o.running }),
        },
        exercises: built?.exercises.length ? built.exercises : null, warmup: built?.exercises.length ? weekWarmup(built.warmup) : null, rest: null,
      };
    }

    const mealsOnly = !data.workouts;
    const after = d.nextAfter;
    const canTrain = isToday && !data.trainedToday && !!data.next && !mealsOnly;
    const trainName = data.next?.item.kind === "split" ? PART_PHOTO[data.next.item.part] : data.planGoal ? GOAL_PHOTO[data.planGoal] : null;
    return {
      ...base, kind: mealsOnly ? "meals" : "rest", status: null, item: null, trainItem: canTrain ? data.next : null,
      title: mealsOnly ? mealsTitle(d.meals) ?? DAY_NAMES[d.weekday] ?? "" : "Rest day", line: "", photo: null, canPlay: false,
      // Without meals there is nothing to open, except today (the next workout and "Feel like training?").
      expandable: d.meals.length > 0 || (isToday && !mealsOnly),
      hero: null, exercises: null, warmup: null,
      rest: mealsOnly ? null : {
        next: after ? nextLine(itemTitle(after.item), after.date, data.today) : null,
        train: canTrain && data.next ? { title: TRAIN_TODAY.title, line: TRAIN_TODAY.line(itemTitle(data.next.item)), button: TRAIN_TODAY.button, photo: photoOf(trainName) } : null,
      },
    };
  });
}
