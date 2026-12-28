export type MealKind = "breakfast" | "lunch" | "dinner" | "snack";
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack1" | "snack2";

export interface MealRecipeNote {
  label: string | null;
  text: string;
}

export interface MealRecipe {
  slug: string;
  name: string;
  sort_order: number;
  meal: MealKind;
  servings: number;
  servings_note: string | null;
  time: string;
  /** Left out of the payload for under-18 viewers (stripPlanNutrition). */
  kcal?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  net_carbs_g?: number | null;
  per_serving: boolean;
  ingredients: string[];
  steps: string[];
  notes: MealRecipeNote[];
}

export interface MealPlanEntry {
  week: number;
  /** 1 = Monday */
  day: number;
  slot: MealSlot;
  label: string;
  /** null = plain fruit, no recipe */
  recipe_slug: string | null;
  leftovers: boolean;
  /** Only in a plan saved from the quiz with 2 or 3 meals a day: the meal it is eaten at, and its place in the day. */
  sitting?: "breakfast" | "lunch" | "dinner" | undefined;
  order?: number | undefined;
  /** The main dish of its meal. */
  main?: boolean | undefined;
}

export interface MealPlanDetails {
  daily_shape: string;
  free_from: string;
  halal_kosher: string;
  prep: string;
  label_checks: string;
  swaps_intro: string;
}

export interface MealPlanSwap {
  avoid: string;
  swap_in: string;
}

export interface MealPlanContent {
  sort_order: number;
  slug: string;
  name: string;
  summary: string;
  weeks: number;
  days_per_week: number;
  goals: string[];
  primary_diet: string;
  diets: string[];
  free_from: string[];
  free_from_with_swaps: string[];
  ingredients: string[];
  rhythms: string[];
  tags: string[];
  details: MealPlanDetails;
  swaps: MealPlanSwap[];
  recipes: MealRecipe[];
  entries: MealPlanEntry[];
}
