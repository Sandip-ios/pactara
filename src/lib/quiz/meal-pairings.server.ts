// Server-only: the approved meal pairings for all four weeks (~190 KB) must never reach client bundles.
import pairings from "./meal-pairings.json";
import type { MealPairings } from "./quiz-types";

export const MEAL_PAIRINGS = pairings as unknown as Record<string, MealPairings>;
export const getMealPairings = (slug: string): MealPairings | null => MEAL_PAIRINGS[slug] ?? null;
