/**
 * New Discover › For you: pure rules for the two hero cards (state, order and
 * the link under the dots), the remembered tab, and the plan rows.
 */
export type HeroKind = "workout" | "meal";
export type HeroState = "continue" | "match" | "quiz";
export type HeroLink = { label: string; target: "plan" | "groceries" | "retake" };
export type HeroCard = { kind: HeroKind; state: HeroState; link: HeroLink | null };

/** On a plan wins, then a saved quiz, else the quiz invite. */
export function heroState(onPlan: boolean, quizTaken: boolean): HeroState {
  return onPlan ? "continue" : quizTaken ? "match" : "quiz";
}

export function heroLink(kind: HeroKind, state: HeroState): HeroLink | null {
  if (state === "continue")
    return kind === "workout" ? { label: "See full plan", target: "plan" } : { label: "Groceries", target: "groceries" };
  if (state === "match")
    return { label: kind === "workout" ? "Retake workout quiz" : "Retake meal quiz", target: "retake" };
  return null;
}

/**
 * The hero pair in swipe order. The card for a plan the person is on comes
 * first; on both or neither, workout first. `meal: null` = meal plans are off,
 * so only the workout card shows.
 */
export function heroCards(input: { workout: HeroState; meal: HeroState | null }): HeroCard[] {
  const card = (kind: HeroKind, state: HeroState): HeroCard => ({ kind, state, link: heroLink(kind, state) });
  const workout = card("workout", input.workout);
  if (!input.meal) return [workout];
  const meal = card("meal", input.meal);
  return input.meal === "continue" && input.workout !== "continue" ? [meal, workout] : [workout, meal];
}

export const DISCOVER_TABS = [
  { key: "foryou", label: "For you" },
  { key: "plans", label: "Plans" },
  { key: "meals", label: "Meals" },
  { key: "workouts", label: "Workouts" },
] as const;
export type DiscoverTabKey = (typeof DISCOVER_TABS)[number]["key"];

/** A legacy ?tab= link wins, then the tab the person last had open. */
export function openingTab(urlTab: string | undefined, remembered: DiscoverTabKey): DiscoverTabKey {
  return urlTab === "plans" || urlTab === "workouts" ? urlTab : remembered;
}

/**
 * The three plan rows on For you. Numbered ("ranked") only when every row has
 * real starts behind it; otherwise the first plans in catalog order, unnumbered.
 */
export function topPlanRows<T extends { id: string }>(plans: readonly T[], starts: Record<string, number>, n = 3) {
  const byStarts = plans
    .map((plan, order) => ({ plan, order, starts: starts[plan.id] ?? 0 }))
    .sort((a, b) => b.starts - a.starts || a.order - b.order)
    .slice(0, n);
  const ranked = byStarts.length === n && byStarts.every((r) => r.starts > 0);
  return { ranked, plans: ranked ? byStarts.map((r) => r.plan) : plans.slice(0, n) };
}

/** "3 of 24 workouts done" plus the bar's fill (0..1). */
export function planProgress(p: { weeks: number; daysPerWeek: number; workoutsDone: number }) {
  const total = Math.max(1, p.weeks * p.daysPerWeek);
  const done = Math.min(Math.max(0, p.workoutsDone), total);
  return { line: `${done} of ${total} workouts done`, fraction: done / total };
}
