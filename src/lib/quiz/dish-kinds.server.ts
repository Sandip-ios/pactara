// Server-only: which dishes of a plan can stand in for each other. Never sent to the page.
import kinds from "./dish-kinds.json";
import type { DishKinds } from "./meal-swaps";

export const DISH_KINDS = kinds as unknown as Record<string, DishKinds>;
export const getDishKinds = (slug: string): DishKinds | null => DISH_KINDS[slug] ?? null;
