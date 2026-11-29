/** Where Back goes on a meal plan screen. Pure so the rules stay testable. */
export type MealBackSearch = { view?: "overview" | "day" | "recipe" | "groceries"; week?: number; day?: number; from?: "plan" };
export type MealBackTarget = { kind: "history" } | { kind: "replace"; search: MealBackSearch };

/**
 * Screens reached inside the plan carry from=plan and go back through history.
 * A screen opened directly (Discover, Home, a notification) goes up one level:
 * day → that week's overview, recipe → its day, groceries → its day.
 */
export function mealBackTarget(s: MealBackSearch, week: number, day: number): MealBackTarget {
  if (s.from === "plan") return { kind: "history" };
  if (s.view === "day") return { kind: "replace", search: { week } };
  return { kind: "replace", search: { view: "day", week, day } };
}
