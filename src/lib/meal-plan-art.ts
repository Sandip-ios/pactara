import { DIET_EMOJI } from './meal-plans/plan-view';

/** Client/server-safe Discover artwork, without importing the full catalog. */
export const MEAL_PLAN_EMOJI: Record<string, string> = {
  'classic-lean': '🥗', 'classic-build': '🍗', 'classic-everyday': '🍲', 'classic-fuel': '🍚',
  'flexi-protein': '🥙', 'flexi-balance': '🥦', 'pescatarian-protein': '🐟', 'pescatarian-balance': '🍤',
  'veggie-protein': '🥕', 'veggie-balance': '🥘', 'plant-protein': '🌱', 'plant-balance': '🫘',
  'paleo-reset': '🥩', 'low-carb-lean': '🥑', 'keto-lean': '🧀',
};
const MEAL_TONES = ['green-yellow', 'peach-rose', 'blue-mint', 'lilac-rose', 'yellow-peach'] as const;
export type MealPlanTone = typeof MEAL_TONES[number];
/** Matches the semantic meal gradient tokens in styles.css, also used by the OG canvas. */
export const MEAL_PLAN_GRADIENT_COLORS: Record<MealPlanTone, readonly [string, string]> = {
  'green-yellow': ['#DCFCE7', '#FEF3C7'],
  'peach-rose': ['#FFEDE0', '#FFE4E6'],
  'blue-mint': ['#E0F2FE', '#D1FAE5'],
  'lilac-rose': ['#EDE9FE', '#FFE4E6'],
  'yellow-peach': ['#FEF3C7', '#FFEDE0'],
};
export const mealPlanTone = <T extends { sortOrder: number }>(p: T): MealPlanTone =>
  MEAL_TONES[((p.sortOrder - 1) % MEAL_TONES.length + MEAL_TONES.length) % MEAL_TONES.length] ?? 'green-yellow';

type ArtPlan = { slug: string } & (
  | { primaryDiet: string | null; sortOrder: number }
  | { primary_diet: string; sort_order: number }
);
export function mealPlanArt(plan: ArtPlan): { emoji: string; tone: MealPlanTone } {
  const primaryDiet = 'primaryDiet' in plan ? plan.primaryDiet : plan.primary_diet;
  const sortOrder = 'sortOrder' in plan ? plan.sortOrder : plan.sort_order;
  return {
    emoji: MEAL_PLAN_EMOJI[plan.slug] ?? DIET_EMOJI[primaryDiet ?? ''] ?? '🥗',
    tone: mealPlanTone({ sortOrder }),
  };
}