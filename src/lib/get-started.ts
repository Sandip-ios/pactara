/**
 * Get started card (new-version Home, new-signup accounts only): which rows
 * show, their state and wording, the count and bar. Pure; data comes from
 * getGetStarted (get-started.functions.ts).
 * TODO(follow row): a "Follow people" row may be added later, but only into
 * the row set frozen when the card first appears (get_started.rows), never mid-way.
 */
import { quizDaysFrom } from "./plan-quiz";

export type GetStartedRowKey = "workout" | "meal" | "how";
export const GET_STARTED_ROWS: GetStartedRowKey[] = ["workout", "meal", "how"];
export const WORKOUT_QUESTIONS = 4;

export type WorkoutInput = {
  /** Active plan run, else the latest one (any plan run counts as started). */
  plan: { slug: string; name: string; week: number; weeks: number; active: boolean } | null;
  priorPlan: boolean;
  /** A training split from the plan setup counts as their workout plan. */
  split?: { label: string; days: number } | null;
  /** Finished quiz match (profiles.plan_quiz), when no plan was started. */
  match: { name: string; search: Record<string, string | number> } | null;
  answered: number;
  next: Record<string, string | number>;
};
export type MealInput = {
  plan: { slug: string; name: string } | null;
  priorPlan: boolean;
  match: { name: string } | null;
  answered: number;
  total: number;
  next: Record<string, string | number>;
};
export type GetStartedInput = {
  rows: GetStartedRowKey[];
  mealsOn: boolean;
  workout: WorkoutInput;
  meal: MealInput;
  howDone: boolean;
  hidden: boolean;
  allDoneShown: boolean;
};

export type GetStartedLink =
  | { to: "/find-plan"; search: Record<string, string | number> }
  | { to: "/find-meal-plan"; search: Record<string, string | number> }
  | { to: "/plans/$slug"; slug: string }
  | { to: "/meal-plans/$slug"; slug: string }
  | { to: "/plan-setup" }
  | { to: "/my-week" }
  | { to: "how" };
export type GetStartedRow = { key: GetStartedRowKey; title: string; subtitle: string; done: boolean; link: GetStartedLink };
export type GetStartedView =
  | { kind: "none" }
  | { kind: "all-set" }
  | { kind: "card"; rows: GetStartedRow[]; done: number; total: number; barPercent: number };

export function workoutRow(w: WorkoutInput): GetStartedRow {
  // An active plan still comes first, as it does for the daily workout.
  if (w.split && !w.plan?.active) return { key: "workout", title: `${w.split.label} split`, subtitle: `Started · ${w.split.days} ${w.split.days === 1 ? "day" : "days"} a week`, done: true, link: { to: "/my-week" } };
  if (w.plan || w.priorPlan) {
    if (w.plan?.active) return { key: "workout", title: w.plan.name, subtitle: "Started · It's on your Today card", done: true, link: { to: "/plans/$slug", slug: w.plan.slug } };
    if (w.plan) return { key: "workout", title: w.plan.name, subtitle: "Open your plan", done: true, link: { to: "/plans/$slug", slug: w.plan.slug } };
    return { key: "workout", title: "Find your workout plan", subtitle: "Done", done: true, link: { to: "/find-plan", search: {} } };
  }
  if (w.match) return { key: "workout", title: "Find your workout plan", subtitle: `Your match is ready: ${w.match.name}`, done: false, link: { to: "/find-plan", search: w.match.search } };
  if (w.answered > 0) return { key: "workout", title: "Find your workout plan", subtitle: `${Math.min(w.answered, WORKOUT_QUESTIONS)} of ${WORKOUT_QUESTIONS} answered · Keep going`, done: false, link: { to: "/find-plan", search: w.next } };
  return { key: "workout", title: "Find your workout plan", subtitle: `${WORKOUT_QUESTIONS} quick questions to find your match`, done: false, link: { to: "/find-plan", search: {} } };
}

export function mealRow(m: MealInput): GetStartedRow {
  if (m.plan) return { key: "meal", title: m.plan.name, subtitle: "Started · It's on your Today card", done: true, link: { to: "/meal-plans/$slug", slug: m.plan.slug } };
  if (m.priorPlan) return { key: "meal", title: "Find your meal plan", subtitle: "Done", done: true, link: { to: "/find-meal-plan", search: {} } };
  if (m.match) return { key: "meal", title: "Find your meal plan", subtitle: `Your match is ready: ${m.match.name}`, done: false, link: { to: "/find-meal-plan", search: m.next } };
  if (m.answered > 0) return { key: "meal", title: "Find your meal plan", subtitle: `${Math.min(m.answered, m.total)} of ${m.total} answered · Keep going`, done: false, link: { to: "/find-meal-plan", search: m.next } };
  return { key: "meal", title: "Find your meal plan", subtitle: `${m.total} quick questions about how you eat`, done: false, link: { to: "/find-meal-plan", search: {} } };
}

export function howRow(done: boolean): GetStartedRow {
  return { key: "how", title: "How Pactara works", subtitle: done ? "Done" : "4 quick things to know", done, link: { to: "how" } };
}

/** 4% sliver at zero, otherwise done/total. */
export const barPercent = (done: number, total: number) => (total <= 0 || done <= 0 ? 4 : Math.round((done / total) * 100));

export function getStartedView(i: GetStartedInput): GetStartedView {
  if (i.hidden) return { kind: "none" };
  const rows = i.rows
    .filter((k) => k !== "meal" || i.mealsOn)
    .map((k) => (k === "workout" ? workoutRow(i.workout) : k === "meal" ? mealRow(i.meal) : howRow(i.howDone)));
  if (rows.length === 0) return { kind: "none" };
  const done = rows.filter((r) => r.done).length;
  if (done === rows.length) return i.allDoneShown ? { kind: "none" } : { kind: "all-set" };
  return { kind: "card", rows, done, total: rows.length, barPercent: barPercent(done, rows.length) };
}

/** Workout answers saved so far (plan_answers) and the quiz URL that resumes them. */
export function workoutProgress(a: { workout_goal: string | null; experience: string | null; equipment: string[] | null; days: number | null }) {
  const parts = [a.workout_goal, a.experience, a.equipment?.length ? a.equipment : null, a.days];
  let answered = 0;
  for (const p of parts) { if (p == null) break; answered++; }
  const next: Record<string, string | number> = { step: answered + 1 };
  if (a.workout_goal) next["goal"] = a.workout_goal;
  if (answered >= 2 && a.experience) next["exp"] = a.experience;
  if (answered >= 3 && a.equipment?.length) next["gear"] = a.equipment.join(",");
  const quizDays = quizDaysFrom(a.days);
  if (answered >= 4 && quizDays) next["days"] = quizDays;
  return { answered, next };
}

/** Meal answers saved so far, out of the real question count (goal skipped when it carries). */
export function mealProgress(a: { meal_goal: string | null; diet: string | null; allergies: string[] | null; restrictions: string[] | null; dislikes: string[] | null; meal_rhythm: string | null }, carriedGoal: string | undefined) {
  const total = carriedGoal ? 4 : 5;
  const goalSet = Boolean(carriedGoal || a.meal_goal);
  const rest = [a.diet != null, a.allergies != null || a.restrictions != null, a.dislikes != null, a.meal_rhythm != null];
  const answered = (carriedGoal ? 0 : goalSet ? 1 : 0) + rest.filter(Boolean).length;
  // The quiz clamps step to its first missing answer, so a high step lands on the next question (or results).
  const next: Record<string, string | number> = carriedGoal ? { step: 6, from: "workout" } : { step: 6 };
  return { answered, total, complete: goalSet && rest.every(Boolean), next };
}
