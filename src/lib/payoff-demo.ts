/**
 * Preview-only sample of the plan setup's last screen (/plan-setup-demo?payoff=…):
 * every state it can be in, from the same made-up members the Your week sample
 * uses and the same pure rules as the real screen. Nothing is read or saved.
 */
import { demoSetupResult } from "@/lib/plan-setup-demo";
import { nextSevenDays, payoffLine, payoffNotes, payoffOpenDay, payoffWeeks, savedWeek, savedWorkoutCount, type PayoffNote, type SetupSaved } from "@/lib/setup-week";
import { sampleBuild, sampleMeals, weekDemo, type WeekDemoState } from "@/lib/week-demo";
import { weekDayViews, type WeekDayView } from "@/lib/week-view";
import type { SetupAnswers } from "@/lib/plan-setup-flow";

export const PAYOFF_DEMO_STATES = [
  { key: "both", label: "Workouts and meals" },
  { key: "rest", label: "Rest day today" },
  { key: "workouts", label: "Workouts only" },
  { key: "meals", label: "Meals only" },
  { key: "plan", label: "Ready-made plan" },
  { key: "seven", label: "7 training days" },
  { key: "long", label: "Long name" },
  { key: "loading", label: "Still loading" },
  { key: "failed", label: "Week didn't load" },
  { key: "no-meals", label: "No safe meal plan" },
  { key: "no-plan", label: "No plan found" },
] as const;
export type PayoffDemoState = (typeof PAYOFF_DEMO_STATES)[number]["key"];
export const isPayoffDemoState = (v: unknown): v is PayoffDemoState => PAYOFF_DEMO_STATES.some((s) => s.key === v);

export type PayoffDemo = { firstName: string; line: string; notes: PayoffNote[]; days: WeekDayView[] | null; open: string | null };
const WEEK_STATE: Record<PayoffDemoState, WeekDemoState> = {
  both: "training", rest: "rest", workouts: "workouts", meals: "meals", plan: "plan", seven: "seven", long: "training", loading: "training", failed: "training", "no-meals": "workouts", "no-plan": "meals",
};
export const LONG_FIRST_NAME = "Maximiliana-Josephine Featherstonehaugh";

/** One state of the last screen for the sample. */
export function payoffDemo(state: PayoffDemoState, today: string): PayoffDemo {
  const firstName = state === "long" ? LONG_FIRST_NAME : "Alex";
  const base = weekDemo(WEEK_STATE[state], today);
  const want = state === "no-meals" ? "both" as const : state === "no-plan" ? "work" as const : base.answers.want ?? "both";
  const counts = { workouts: state === "no-plan" ? null : base.data.workouts ? base.answers.days.length : null, meals: state === "no-plan" ? false : base.data.hasMeals };
  const notes = payoffNotes({ workout: counts.workouts, mealPlan: counts.meals }, want);
  const line = payoffLine(counts);
  if (state === "no-plan") return { firstName, line, notes, days: [], open: null };
  if (state === "loading") return { firstName, line, notes, days: null, open: null };
  if (state === "failed") {
    const saved = demoSetupResult(base.answers, { teen: false, mealsOn: true }, today, true);
    const days = saved.conflict ? [] : weekDayViews(savedWeek(saved, base.answers, today), { running: false, build: () => null });
    return { firstName, line, notes, days, open: payoffOpenDay(days) };
  }
  const days = nextSevenDays(payoffWeeks(today).flatMap((week) => {
    const d = weekDemo(WEEK_STATE[state], today, { week });
    return weekDayViews(d.data, { running: false, build: d.build });
  }), today);
  return { firstName, line, notes, days, open: payoffOpenDay(days) };
}

/** The sample flow's own last screen: the week its made-up save reply gives, with sample exercises and meals for every day. */
export function samplePayoff(saved: SetupSaved, answers: SetupAnswers, today: string, o: { failed: boolean }): { line: string; days: WeekDayView[]; open: string | null } {
  const data = savedWeek(saved, answers, today);
  if (saved.mealPlan && !o.failed) for (const d of data.days) d.meals = sampleMeals(d.date, today).map((m) => ({ ...m, key: `${d.date}-${m.key}` }));
  const days = weekDayViews(data, { running: false, build: (_date, item) => (o.failed ? null : sampleBuild(item)) });
  return { line: payoffLine({ workouts: savedWorkoutCount(saved.workout), meals: !!saved.mealPlan }), days, open: payoffOpenDay(days) };
}
