/** Where Back goes on a meal plan screen. Pure so the rules stay testable. */
export type MealBackView = "overview" | "day" | "recipe" | "groceries";
export type MealBackSearch = { view?: MealBackView; week?: number; day?: number };
export type MealBackTarget = { kind: "history" } | { kind: "replace"; search: MealBackSearch } | { kind: "home" };

/**
 * With a previous screen in the app (canGoBack), Back always returns to it,
 * whoever opened this screen: Your week, Home, Discover or the plan itself.
 * Only a cold start straight on the link (a notification, a pasted URL) has
 * nothing to return to, so it goes up one level, replacing the entry so Back
 * can never loop: recipe → its day, groceries → its day, day → that week's
 * overview, overview → Home.
 */
export function mealBackTarget(view: MealBackView | undefined, week: number, day: number, canGoBack: boolean): MealBackTarget {
  if (canGoBack) return { kind: "history" };
  if (view === "recipe" || view === "groceries") return { kind: "replace", search: { view: "day", week, day } };
  if (view === "day") return { kind: "replace", search: { week } };
  return { kind: "home" };
}
