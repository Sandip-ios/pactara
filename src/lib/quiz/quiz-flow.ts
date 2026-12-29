/**
 * The public quiz (/quiz): its order of screens, titles, progress, what is
 * kept on the device and what the server is asked. The questions themselves
 * (options, copy, photos) are the plan setup's own (plan-setup-flow.ts); this
 * file only holds what differs there: a first name, no Keto, no eating window
 * and no split question. Pure: no React, no I/O.
 */
import {
  EMPTY_SETUP_ANSWERS, canContinueSetup, cleanSetupAnswers, parseSetupSaved, rhythmOptions, setupButton, setupQuestions, setupSub, setupTitle,
  type SetupAnswers, type SetupOptions, type SetupQuestion,
} from "@/lib/plan-setup-flow";
import { wantsMeals, wantsWorkouts } from "@/lib/plan-setup";
import { QUIZ_WEEK_VERSION, type QuizInput, type QuizWeek } from "./quiz-types";
import { UTM_KEYS, type Utm } from "./quiz-visitor";

/** How old a quiz may be when it is saved. */
export const QUIZ_MAX_DAYS_BACK = 30;

export type QuizQuestion = "name" | Exclude<SetupQuestion, "split">;
export type QuizStep = "opening" | QuizQuestion | "building" | "result" | "android" | "android-done" | "save" | "too-young";
const STEPS: QuizStep[] = ["opening", "name", "want", "goal", "experience", "equipment", "days", "diet", "avoid", "rhythm", "building", "result", "android", "android-done", "save", "too-young"];
export const isQuizStep = (v: unknown): v is QuizStep => typeof v === "string" && (STEPS as string[]).includes(v);

/** "Lose fat" is shown to everyone. Keto and the eating window are left out by cleanQuizAnswers and the screens. */
export const QUIZ_OPTIONS: SetupOptions = { teen: false, mealsOn: true };
export type QuizState = { name: string; answers: SetupAnswers };

/* ---------------------------------- name ---------------------------------- */

export const NAME_MAX = 30;
/** Trimmed, one space between words, at most 30 characters, first letter capital. */
export function cleanName(raw: string): string {
  const letters = Array.from(raw.replace(/\s+/g, " ").trim()).slice(0, NAME_MAX);
  const [first = "", ...rest] = letters;
  return (first.toLocaleUpperCase() + rest.join("")).trim();
}

/* --------------------------------- answers -------------------------------- */

export function cleanQuizAnswers(a: SetupAnswers): SetupAnswers {
  const next = cleanSetupAnswers({ ...a, split: null }, QUIZ_OPTIONS);
  return { ...next, diet: next.diet === "keto" ? null : next.diet, rhythm: next.rhythm === "16-8" ? null : next.rhythm };
}
/** The approved order: "3 and snacks" on top, no eating window. The quiz words "2 meals" its own way. */
export const quizRhythms = () => {
  const list = rhythmOptions(false).filter((r) => r.value !== "16-8").map((r) => (r.value === "2-meals" ? { ...r, hint: "Two big meals, no snacks" } : r));
  return [...list.filter((r) => r.value === "3-meals-snacks"), ...list.filter((r) => r.value !== "3-meals-snacks")];
};

/** The questions of this path, in order. Before "want" is answered it counts as the longest path. */
export function quizQuestions(a: SetupAnswers): QuizQuestion[] {
  return ["name", ...setupQuestions(a, QUIZ_OPTIONS).filter((q): q is Exclude<SetupQuestion, "split"> => q !== "split")];
}
export const isLastQuizQuestion = (step: QuizStep, a: SetupAnswers) => quizQuestions(a).at(-1) === step;
export function canContinueQuiz(step: QuizQuestion, s: QuizState): boolean {
  return step === "name" ? cleanName(s.name) !== "" : canContinueSetup(step, s.answers, QUIZ_OPTIONS);
}
/** The first question without an answer; null when the quiz is complete. */
export const firstOpenQuiz = (s: QuizState): QuizQuestion | null => quizQuestions(s.answers).find((q) => q !== "avoid" && !canContinueQuiz(q, s)) ?? null;

export function nextQuizStep(step: QuizQuestion, a: SetupAnswers): QuizStep {
  const q = quizQuestions(a);
  return q[q.indexOf(step) + 1] ?? "building";
}
export function previousQuizStep(step: QuizStep, a: SetupAnswers): QuizStep | null {
  if (step === "opening") return null;
  if (step === "android" || step === "android-done" || step === "save") return "result";
  if (step === "too-young") return "save";
  const q = quizQuestions(a);
  if (step === "building" || step === "result") return q.at(-1)!;
  const i = q.indexOf(step);
  return i > 0 ? q[i - 1]! : "opening";
}
/** One step out of the questions plus the building moment: 10% a question on the full path. */
export function quizPercent(step: QuizStep, a: SetupAnswers): number {
  const q = quizQuestions(a);
  const i = q.indexOf(step as QuizQuestion);
  return i < 0 ? 100 : Math.round(((i + 1) / (q.length + 1)) * 100);
}

/* ----------------------------------- copy ---------------------------------- */

export function quizTitle(step: QuizQuestion, s: QuizState): string[] {
  if (step === "name") return ["What's your first name?"];
  if (step === "want") return [`What do you want help with, ${cleanName(s.name)}?`];
  // There is no split question here, so days can be the last one for every goal.
  if (step === "days" && s.answers.want === "work") return ["Last one.", "Which days can you train?"];
  return setupTitle(step, s.answers, QUIZ_OPTIONS);
}
export const quizSub = (step: QuizQuestion, a: SetupAnswers) => (step === "name" ? "So we can make this plan yours." : step === "avoid" ? "We'll leave these out of your plan." : setupSub(step, a));
/** Under "Add a food": a disliked food can stay in a dish when nothing in the plan can replace it. */
export const QUIZ_FOOD_SUB = "We'll skip these when we can.";
export function quizButton(step: QuizQuestion, a: SetupAnswers): string {
  if (step === "days" && a.want === "work") return "Build my workouts";
  return (step === "name" ? null : setupButton(step, a, QUIZ_OPTIONS)) ?? "Continue";
}
export const resultTitle = (name: string) => (cleanName(name) ? `${cleanName(name)}, your plan is ready` : "Your plan is ready");
export const saveTitle = (name: string) => (cleanName(name) ? `Save your plan, ${cleanName(name)}` : "Save your plan");
export const NO_SAFE_MEALS = "We don't have a meal plan that's safe for everything you picked yet.";

/* ---------------------------------- server --------------------------------- */

/** What the server is asked: only the answers of this path, never the name. Null while something is missing. */
export function quizInput(s: QuizState, seed: string, today: string): QuizInput | null {
  const a = cleanQuizAnswers(s.answers);
  if (!a.want || !a.goal || firstOpenQuiz({ ...s, answers: a })) return null;
  return {
    want: a.want, goal: a.goal, seed, today,
    ...(wantsWorkouts(a.want) ? { experience: a.experience!, equipment: [...a.equipment], days: [...a.days].sort((x, y) => x - y) } : {}),
    ...(wantsMeals(a.want) ? { diet: a.diet!, avoid: [...a.avoid], dislikes: [...a.dislikes], rhythm: a.rhythm! } : {}),
  };
}
/** Same answers, same week: a kept week is shown again only while this stays the same. */
export function answersKey(s: QuizState): string {
  const i = quizInput(s, "", "");
  return i ? JSON.stringify({ ...i, equipment: i.equipment && [...i.equipment].sort(), avoid: i.avoid && [...i.avoid].sort(), dislikes: i.dislikes && [...i.dislikes].sort() }) : "";
}

/* ---------------------------------- resume --------------------------------- */

export type QuizSaved = { step: QuizStep; name: string; answers: SetupAnswers; seed: string; utm: Utm; result: { key: string; week: QuizWeek } | null };
export const isSeed = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{8,64}$/i.test(v);

/** The step this state can really show: never past an open question, and a result only with its own week. */
export function settleStep(step: QuizStep, s: Pick<QuizSaved, "name" | "answers" | "result">): QuizStep {
  if (step === "opening" || step === "name") return step;
  const open = firstOpenQuiz(s);
  if (step === "building" || step === "result" || step === "android" || step === "android-done" || step === "save" || step === "too-young") {
    if (open) return open;
    if (step === "building") return step;
    return s.result && s.result.key === answersKey(s) ? step : "building";
  }
  const q = quizQuestions(s.answers);
  const at = q.includes(step) ? step : q.at(-1)!;
  return open && q.indexOf(at) > q.indexOf(open) ? open : at;
}

/** A kept quiz read back safely; null when it can't be used. */
export function parseQuizSaved(raw: unknown): QuizSaved | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (!isQuizStep(r["step"]) || !isSeed(r["seed"])) return null;
  const parsed = parseSetupSaved({ step: "want", answers: r["answers"] }, QUIZ_OPTIONS);
  const answers = parsed ? cleanQuizAnswers(parsed.answers) : EMPTY_SETUP_ANSWERS;
  const name = typeof r["name"] === "string" ? cleanName(r["name"]) : "";
  const res = r["result"] as { key?: unknown; week?: { v?: unknown } } | null | undefined;
  const result = res && typeof res.key === "string" && res.week && res.week.v === QUIZ_WEEK_VERSION ? { key: res.key, week: res.week as QuizWeek } : null;
  const u = (r["utm"] ?? {}) as Record<string, unknown>;
  const utm: Utm = {};
  for (const k of UTM_KEYS) if (typeof u[k] === "string") utm[k] = (u[k] as string).slice(0, 100);
  const saved = { name, answers, result };
  // The Android screens reopen on the week they came from.
  const step = r["step"] === "android" || r["step"] === "android-done" ? "result" : r["step"] === "too-young" ? "save" : r["step"];
  return { ...saved, step: settleStep(step, saved), seed: r["seed"], utm };
}

/** The local date the kept week was built on; null for meals only, which don't depend on it. */
export const weekDate = (week: QuizWeek) => week.workouts?.save.startDate ?? null;
/** A week too old to be saved is left out, so the same answers build a new one. */
export function dropOldWeek(s: QuizSaved, today: string): QuizSaved {
  const date = s.result ? weekDate(s.result.week) : null;
  if (!date || (Date.parse(today) - Date.parse(date)) / 86_400_000 <= QUIZ_MAX_DAYS_BACK) return s;
  const next = { ...s, result: null };
  return { ...next, step: settleStep(s.step, next) };
}

/** Every screen Back should pass through to reach this one, first to last. */
export function stepsUpTo(step: QuizStep, a: SetupAnswers): QuizStep[] {
  const back: QuizStep[] = [step];
  for (let p = previousQuizStep(step, a); p; p = previousQuizStep(p, a)) back.unshift(p);
  return back;
}
