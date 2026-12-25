/**
 * Preview-only sample of the Your week page (/week-demo): made-up members in
 * every state, laid out by the same pure rules the real page uses. Same host
 * rule as the other samples; nothing is read or saved.
 */
import { addDays } from "@/lib/meal-plans/plan-view";
import { recipePhotoUrl } from "@/lib/meal-plans/recipe-photos";
import type { MealSlot } from "@/lib/meal-plans/types";
import { EMPTY_SETUP_ANSWERS, type SetupAnswers } from "@/lib/plan-setup-flow";
import { splitWeek, splitWeekday, trainingOrder, type SplitKey } from "@/lib/training-split";
import { landingDates, nextWorkout, weekDates, weekDays, weekLimits, weekStartOf, type WeekMeal, type WeekSource } from "@/lib/week-plan";
import type { BuiltWorkout, WeekData, WeekDayData, WeekItem } from "@/lib/week-view";

export { planSetupDemoAllowed as weekDemoAllowed } from "@/lib/plan-setup-demo";

export const WEEK_DEMO_STATES = [
  { key: "training", label: "Training day" },
  { key: "rest", label: "Rest day today" },
  { key: "missed", label: "Missed workout" },
  { key: "done", label: "All done" },
  { key: "workouts", label: "Workouts only" },
  { key: "meals", label: "Meals only" },
  { key: "m1", label: "1 meal" },
  { key: "m2", label: "2 meals" },
  { key: "m4", label: "4 meals" },
  { key: "m5", label: "5 meals" },
  { key: "m8", label: "8 meals and 4 snacks" },
  { key: "long", label: "Long names and no photos" },
  { key: "seven", label: "7 training days" },
  { key: "plan", label: "Ready-made plan week 5" },
  { key: "past", label: "Past week" },
  { key: "next", label: "Next week" },
] as const;
export type WeekDemoState = (typeof WEEK_DEMO_STATES)[number]["key"];
export const isWeekDemoState = (v: unknown): v is WeekDemoState => WEEK_DEMO_STATES.some((s) => s.key === v);

const MAINS: [string, string][] = [
  ["Breakfast", "greek-yogurt-parfait-with-nut-free-granola-and-berries"], ["Lunch", "chicken-rice-and-roasted-veg-bowl"], ["Dinner", "beef-bolognese-with-gluten-free-pasta"],
  ["Meal 4", "sheet-pan-salmon-with-broccoli-and-sweet-potato"], ["Meal 5", "turkey-taco-bowl"], ["Meal 6", "chicken-burrito-bowl"], ["Meal 7", "tuna-and-white-bean-salad"], ["Meal 8", "beef-and-bean-chili"],
];
const SNACKS = ["cottage-cheese-with-pineapple", "whey-shake-with-banana", "greek-yogurt-with-berries", "apple-or-pear-with-sunflower-seed-butter"];
const WEEK_MAINS: [string, string, string][] = [
  ["berry-protein-oats", "turkey-taco-bowl", "sheet-pan-salmon-with-broccoli-and-sweet-potato"],
  ["greek-yogurt-parfait-with-nut-free-granola-and-berries", "chicken-rice-and-roasted-veg-bowl", "beef-bolognese-with-gluten-free-pasta"],
  ["apple-cinnamon-protein-oats", "tuna-and-white-bean-salad", "chicken-fajita-bowl-with-black-beans"],
  ["protein-overnight-oats-with-greek-yogurt", "chicken-burrito-bowl", "beef-and-bean-chili"],
  ["cottage-cheese-protein-pancakes", "chicken-quinoa-and-cucumber-salad", "baked-salmon-with-asparagus-and-wild-rice"],
  ["turkey-sausage-and-egg-scramble-with-potatoes", "turkey-and-lentil-soup", "chicken-shawarma-bowls-with-lemon-garlic-dressing"],
  ["banana-protein-pancakes-egg-free", "chicken-pesto-pasta-salad", "roast-chicken-with-carrots-and-green-beans"],
];
const LONG_NAME = "Slow-cooked pulled chicken with roasted sweet potato wedges, charred corn, pickled red onion and a lime yogurt dressing";
const title = (slug: string) => { const t = slug.replace(/-/g, " "); return t.charAt(0).toUpperCase() + t.slice(1); };
const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner"];

function meal(date: string, i: number, label: string, slug: string, snack: boolean, eaten: ReadonlySet<string>, plain: boolean): WeekMeal {
  const key = `${date}-${snack ? "s" : "m"}${i}`;
  return {
    key, slot: snack ? (i === 0 ? "snack1" : i === 1 ? "snack2" : null) : SLOTS[i] ?? null, label, name: plain ? (i % 2 ? LONG_NAME : `${title(slug)} with extra greens and a squeeze of lemon`) : title(slug),
    photo: plain ? null : recipePhotoUrl(slug), recipeSlug: slug, eaten: eaten.has(key), snack,
  };
}
function mealsFor(state: WeekDemoState, date: string, today: string, eaten: ReadonlySet<string>): WeekMeal[] {
  if (state === "workouts") return [];
  const plain = state === "long";
  const counts: Partial<Record<WeekDemoState, [number, number]>> = { m1: [1, 0], m2: [2, 0], m4: [4, 1], m5: [5, 2], m8: [8, 4] };
  const special = date === today ? counts[state] : undefined;
  if (special) {
    return [...MAINS.slice(0, special[0]).map(([label, slug], i) => meal(date, i, label, slug, false, eaten, plain)), ...SNACKS.slice(0, special[1]).map((slug, i) => meal(date, i, "Snack", slug, true, eaten, plain))];
  }
  const day = WEEK_MAINS[splitWeekday(date)]!;
  return [...day.map((slug, i) => meal(date, i, ["Breakfast", "Lunch", "Dinner"][i]!, slug, false, eaten, plain)), meal(date, 0, "Snack", SNACKS[splitWeekday(date) % SNACKS.length]!, true, eaten, plain)];
}

const PLAN_DAYS: { title: string; minutes: string; moves: [string, string][] }[] = [
  { title: "Run and Walk", minutes: "25", moves: [["Brisk walk", "5 min"], ["Run 3 min, walk 1 min", "5 rounds"], ["Easy walk", "5 min"]] },
  { title: "Easy Run", minutes: "20", moves: [["Brisk walk", "5 min"], ["Easy run", "12 min"], ["Easy walk", "3 min"]] },
  { title: "Longer Run", minutes: "30", moves: [["Brisk walk", "5 min"], ["Steady run", "20 min"], ["Easy walk", "5 min"]] },
];
const planItem = (n: number): WeekItem => {
  const d = PLAN_DAYS[((n % 3) + 3) % 3]!;
  return { kind: "plan", title: d.title, week: 5 + Math.floor(n / 3), day: (((n % 3) + 3) % 3) + 1, minutes: d.minutes, doneMinutes: null, moves: d.moves.map(([name, dose]) => ({ exerciseId: null, name, dose })) };
};

/** Made-up exercises per body part; the sample has no exercise library, so the tiles show without drawings. */
const MOVES: Record<string, [string, string][]> = {
  Upper: [["Bench Press", "4 × 6 to 8"], ["Lat Pulldown", "4 × 8 to 10"], ["Seated Dumbbell Press", "3 × 8 to 10"], ["Seated Cable Row", "3 × 10 to 12"], ["Incline Dumbbell Press", "3 × 10 to 12"], ["Cable Lateral Raise", "3 × 12 to 15"], ["EZ-Bar Curl", "3 × 10 to 12"], ["Rope Pushdown", "3 × 10 to 12"]],
  Lower: [["Back Squat", "4 × 6 to 8"], ["Romanian Deadlift", "4 × 8 to 10"], ["Leg Press", "3 × 10 to 12"], ["Lying Leg Curl", "3 × 10 to 12"], ["Walking Lunge", "3 × 12"], ["Leg Extension", "3 × 12 to 15"], ["Standing Calf Raise", "4 × 10 to 12"], ["Hanging Knee Raise", "3 × 12"], ["Plank", "3 × 40 sec"]],
};
const LONG_MOVES: [string, string][] = [["Single-Arm Half-Kneeling Landmine Shoulder Press With Pause", "4 × 8 to 10"], ["Incline Dumbbell Hammer Curl Into Overhead Press", "3 × 10 to 12"], ["Cable Rope Overhead Triceps Extension", "3 × 12 to 15"], ["Reverse-Grip EZ-Bar Preacher Curl", "3 × 10 to 12"]];

/** The sample's made-up exercises for a workout (no drawings: the sample has no exercise library). */
export function sampleBuild(item: WeekItem, long = false): BuiltWorkout {
  if (item.kind === "plan") {
    // A plan day that came without its moves (the setup sample's save reply) borrows the sample plan's.
    const moves = item.moves.length ? item.moves : (PLAN_DAYS[(item.day - 1) % PLAN_DAYS.length] ?? PLAN_DAYS[0]!).moves.map(([name, dose]) => ({ exerciseId: null, name, dose }));
    return { minutes: item.minutes, exercises: moves.map((m) => ({ id: null, name: m.name, dose: m.dose, image: null, bg: null })) };
  }
  const list = long ? LONG_MOVES : MOVES[item.part] ?? MOVES[["Lower", "Legs", "Quads", "Hamstrings", "Glutes"].includes(item.part) ? "Lower" : "Upper"]!;
  // A split day leads with its warm-up, the way a generated workout does.
  return { minutes: 60, exercises: list.map(([name, dose]) => ({ id: `sample-${name}`, name, dose, image: null, bg: null })), warmup: ["Cat-Cow", "Band Pull-Apart"].map((name) => ({ id: `sample-${name}`, name, dose: "1 × 10", image: null, bg: null })) };
}
/** The sample's meals for a date: three mains and a snack, each with its own photo. */
export const sampleMeals = (date: string, today: string): WeekMeal[] => mealsFor("training", date, today, new Set());

export type WeekDemo = {
  today: string;
  data: WeekData;
  limits: { first: string; last: string };
  answers: SetupAnswers;
  build: (date: string, item: WeekItem) => BuiltWorkout | null;
};
export type WeekDemoChanges = {
  /** Which week to show; defaults to the state's own (this week, last week for "Past week", next for "Next week"). */
  week?: string | null;
  eaten?: ReadonlySet<string>;
  /** Today's workout was started and finished in the sample. */
  trained?: boolean;
  stopped?: { workouts: boolean; meals: boolean };
  answers?: SetupAnswers | null;
};

/** One made-up member's week. */
export function weekDemo(state: WeekDemoState, realToday: string, c: WeekDemoChanges = {}): WeekDemo {
  // A missed workout needs a day before today in the same week.
  const today = state === "missed" && splitWeekday(realToday) === 0 ? addDays(realToday, 1) : realToday;
  const wd = splitWeekday(today);
  const thisWeek = weekStartOf(today);
  const stopped = c.stopped ?? { workouts: false, meals: false };
  const hasWork = state !== "meals" && !stopped.workouts;
  const hasMeals = state !== "workouts" && !stopped.meals;
  const eaten = c.eaten ?? (state === "done" ? new Set(mealsFor(state, today, today, new Set()).map((m) => m.key)) : new Set<string>());

  const base: SetupAnswers = { ...EMPTY_SETUP_ANSWERS, want: hasWork && hasMeals ? "both" : hasWork ? "work" : "meals", goal: state === "plan" ? "run" : "muscle", experience: "some", equipment: state === "plan" ? ["shoes"] : ["gym"], diet: "classic", avoid: ["Peanuts"], dislikes: [], rhythm: "3-meals-snacks" };
  const split: SplitKey = c.answers?.split ?? (state === "seven" ? "ppl" : state === "long" ? "one" : "ul");
  const offsets = state === "rest" ? [1, 2, 4, 5] : state === "missed" ? [-1, 0, 2, 3] : state === "seven" ? [0, 1, 2, 3, 4, 5, 6] : state === "plan" ? [0, 2, 4] : [0, 1, 3, 4];
  const picked = c.answers?.days.length ? c.answers.days : state === "done" ? Array.from({ length: Math.min(4, wd + 1) }, (_, i) => wd - i) : offsets.map((o) => (((wd + o) % 7) + 7) % 7);
  const days = trainingOrder(picked, wd);
  const startsOn = addDays(thisWeek, -14);

  let source: WeekSource<WeekItem> | null = null;
  if (hasWork) {
    const done = new Map<string, WeekItem>();
    if (state === "plan") {
      // Week 5: every training day before today is finished, in plan order.
      const past: string[] = [];
      for (let d = startsOn; d < today; d = addDays(d, 1)) if (days.includes(splitWeekday(d))) past.push(d);
      past.forEach((d, i) => done.set(d, { ...planItem(i - past.length), doneMinutes: 24 }));
      if (c.trained) done.set(today, { ...planItem(0), doneMinutes: 26 });
      source = { today, startsOn, trainingDays: days, done, active: new Set(), upcoming: (i) => (i + (c.trained ? 1 : 0) < 12 ? planItem(i + (c.trained ? 1 : 0)) : null) };
    } else {
      const slots = splitWeek(split, days) ?? splitWeek("full", days)!;
      const item = (i: number, minutes: number | null = null): WeekItem => { const s = slots[((i % slots.length) + slots.length) % slots.length]!; return { kind: "split", part: s.part, abs: s.abs, calves: s.calves, calfSets: s.calfSets, doneMinutes: minutes }; };
      // Earlier training days were all done, except yesterday in the "Missed workout" sample.
      const past: string[] = [];
      for (let d = startsOn; d < today; d = addDays(d, 1)) if (days.includes(splitWeekday(d)) && !(state === "missed" && d === addDays(today, -1)) && !(state === "past" && d === addDays(thisWeek, -7 + splitWeekday(addDays(today, 1))))) past.push(d);
      past.forEach((d, i) => done.set(d, item(i - past.length, 52 + ((i * 7) % 11))));
      const finishedToday = c.trained || state === "done";
      if (finishedToday) done.set(today, item(0, 58));
      source = { today, startsOn, trainingDays: days, done, active: new Set(), upcoming: (i) => item(i + (finishedToday ? 1 : 0)) };
    }
  }

  const limits = weekLimits({ today, starts: [hasWork ? startsOn : null, hasMeals ? startsOn : null], ends: [null] });
  const weekStart = c.week ?? (state === "past" ? addDays(thisWeek, -7) : state === "next" ? addDays(thisWeek, 7) : thisWeek);
  const dates = weekDates(weekStart);
  const slots = source ? weekDays(source, weekStart) : null;
  const landing = source ? [...landingDates(source, addDays(dates[6]!, 8)).entries()] : [];
  const dayList: WeekDayData[] = dates.map((date, i) => {
    const slot = slots?.[i]?.slot ?? { kind: "rest" as const };
    const after = slot.kind === "rest" && date >= today ? landing.find(([d]) => d > date) : undefined;
    return { date, weekday: i, slot, meals: hasMeals ? mealsFor(state, date, today, eaten) : [], mealRef: hasMeals ? { week: 1, day: i + 1 } : null, nextAfter: after ? { date: after[0], item: after[1] } : null };
  });

  const answers: SetupAnswers = c.answers ?? { ...base, days: hasWork ? [...days].sort((a, b) => a - b) : [], split: hasWork && state !== "plan" ? split : null };
  return {
    today, limits, answers,
    data: {
      today, weekStart, workouts: !hasWork ? null : state === "plan" ? "plan" : "split", hasMeals, minutes: hasWork && state !== "plan" ? 60 : null, planGoal: state === "plan" && hasWork ? "run" : null,
      days: dayList, next: source ? nextWorkout(source) : null, trainedToday: !!source?.done.has(today),
    },
    build: (_date, item) => sampleBuild(item, state === "long"),
  };
}
