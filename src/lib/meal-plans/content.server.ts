// Server-only: the full catalog is ~900 KB and must never reach client bundles.
import catalog from "./catalog.json";
import type { MealPlanContent } from "./types";

export const MEAL_PLAN_CATALOG = catalog as unknown as MealPlanContent[];

export function getMealPlanContent(slug: string): MealPlanContent | null {
  return MEAL_PLAN_CATALOG.find((p) => p.slug === slug) ?? null;
}
