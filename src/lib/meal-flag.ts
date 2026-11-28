// meal_plans_enabled: one global switch (public.app_flags), off by default.
export const MEAL_FLAG_KEY = "meal_plans_enabled";
export const MEAL_OVERRIDE_KEY = "pactara-mealplans-override";

/** Preview-only ?mealplans=1 / ?mealplans=0, same hosts as ?v=. */
export function parseMealPlansParam(search: string): boolean | null {
  const v = new URLSearchParams(search).get("mealplans");
  return v === "1" ? true : v === "0" ? false : null;
}

/** New version only; the preview override wins, otherwise the stored flag. */
export function resolveMealPlans(version: "classic" | "new", flag: boolean | null | undefined, override: boolean | null): boolean {
  if (version !== "new") return false;
  return override ?? flag === true;
}
