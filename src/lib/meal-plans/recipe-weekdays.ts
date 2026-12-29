/**
 * Recipes are written for a plan that starts on a Monday, and some name days.
 * These rewrite the names when a recipe is shown for a plan that may start on
 * another day; the catalog itself stays as written. Pure.
 */
import type { MealPlanContent, MealRecipe } from "./types";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY = `(?:${DAYS.join("|")})`;
const NAME = new RegExp(`\\b${DAY}\\b`, "g");
/** Cooking ahead: "make the week's jars on Sunday" is the day before the week, not its last day. */
const PREP = /\b((?:make|boil)\b[^.]*?) on Sunday\b(?!'s| night)/gi;
const NIGHT = new RegExp(`\\bon (${DAY}) night\\b`, "g");
const MEALS_OF = new RegExp(`\\b(${DAY}'s(?: and ${DAY}'s)*) (breakfast|lunch|dinner)(?:e?s)?\\b`, "g");
const dayNumber = (name: string) => `Day ${DAYS.indexOf(name) + 1}`;

/** For the quiz, which counts Day 1 to Day 7: "Saturday's lunch" is "lunch on Day 6". */
export const quizDayWords = (text: string): string =>
  text
    .replace(PREP, "$1 the day before Day 1")
    .replace(NIGHT, (_, day: string) => `on the night of ${dayNumber(day)}`)
    .replace(MEALS_OF, (_, days: string, meal: string) => `${meal} on ${days.replace(/'s/g, "").replace(NAME, dayNumber)}`)
    .replace(NAME, dayNumber);

/**
 * For a plan whose first day is `start` (1 = Monday … 7 = Sunday): every name
 * moves by the same number of days. That is right for cooking ahead too, as the
 * day before the first day has the same name as the seventh.
 */
export const planDayWords = (text: string, start: number): string =>
  start === 1 ? text : text.replace(NAME, (name) => DAYS[(DAYS.indexOf(name) + start - 1) % 7]!);

/** A recipe with `words` applied to the three fields that can name a day. */
export const withDayWords = (r: MealRecipe, words: (text: string) => string): MealRecipe => ({
  ...r,
  servings_note: r.servings_note && words(r.servings_note),
  steps: r.steps.map(words),
  notes: r.notes.map((n) => ({ ...n, text: words(n.text) })),
});

/** Plan-level wording moves with a started plan too. Recipes stay with `withDayWords`. */
export const withPlanDayWords = (p: MealPlanContent, start: number): MealPlanContent => {
  if (start === 1) return p;
  // "Weekend lunches" means plan days 6 and 7, not the calendar weekend.
  const day6 = DAYS[(start + 4) % 7]!;
  const day7 = DAYS[(start + 5) % 7]!;
  const words = (text: string) => planDayWords(text, start).replace(/\bWeekend lunches\b/g, `${day6} and ${day7} lunches`);
  return {
    ...p,
    summary: words(p.summary),
    details: {
      daily_shape: words(p.details.daily_shape),
      free_from: words(p.details.free_from),
      halal_kosher: words(p.details.halal_kosher),
      prep: words(p.details.prep),
      label_checks: words(p.details.label_checks),
      swaps_intro: words(p.details.swaps_intro),
    },
    swaps: p.swaps.map((s) => ({ ...s, avoid: words(s.avoid), swap_in: words(s.swap_in) })),
  };
};
