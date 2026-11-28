import { MEAL_DIETS, matchMealPlans, mealAnswersFrom, type MealPlan, type PlanAnswersRow } from './meal-quiz';
import { planToday } from './meal-plans/plan-view';

export type DiscoverMealPlan = MealPlan & {
  averages: { kcal: number; protein: number };
  dinners: { week: number; day: number; label: string }[];
};
export type MealDiscoverData = {
  plans: DiscoverMealPlan[];
  teen: boolean;
  answers: PlanAnswersRow;
  active: { slug: string; startedOn: string } | null;
};
const GOALS: Record<string, string> = {
  'lose-fat': 'lose fat', 'eat-healthier': 'eat healthier',
  'build-muscle': 'build muscle', 'fuel-training': 'fuel training',
};
export function mealGoalLine(goals: string[]) {
  const text = goals.map(g => GOALS[g]).filter(Boolean).join(' or ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : '';
}
export const mealDietLabel = (p: MealPlan) => MEAL_DIETS.find(d => d.value === p.primaryDiet)?.label ?? '';
export const mealCalories = (p: DiscoverMealPlan) => p.averages.kcal.toLocaleString('en-US');
export const mealCaloriesLine = (p: DiscoverMealPlan) => `about ${mealCalories(p)} cal · ${p.averages.protein} g protein a day`;
const MEAL_TONES = ['green-yellow', 'peach-rose', 'blue-mint', 'lilac-rose', 'yellow-peach'] as const;
export const mealPlanTone = (p: MealPlan) => MEAL_TONES[((p.sortOrder - 1) % MEAL_TONES.length + MEAL_TONES.length) % MEAL_TONES.length] ?? 'green-yellow';
export const MEAL_DISCOVER_DIETS = ['all', 'classic', 'flexitarian', 'pescatarian', 'vegetarian', 'vegan', 'paleo', 'low-carb', 'keto'];
export function visibleMealPlans<T extends MealPlan>(plans: T[], teen: boolean): T[] {
  return plans.filter(p => !teen || (p.slug !== 'keto-lean' && p.primaryDiet !== 'keto'))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.slug.localeCompare(b.slug));
}
export function mealDiscoverMatches(data: MealDiscoverData) {
  if (!data.answers.meal_goal || !data.answers.meal_rhythm || data.answers.dislikes == null) return null;
  const answers = mealAnswersFrom(data.answers);
  return answers ? matchMealPlans(visibleMealPlans(data.plans, data.teen), answers) : null;
}
export const MEAL_PLAN_EMOJI: Record<string, string> = {
  'classic-lean': '🥗', 'classic-build': '🍗', 'classic-everyday': '🍲', 'classic-fuel': '🍚',
  'flexi-protein': '🥙', 'flexi-balance': '🥦', 'pescatarian-protein': '🐟', 'pescatarian-balance': '🍤',
  'veggie-protein': '🥕', 'veggie-balance': '🥘', 'plant-protein': '🌱', 'plant-balance': '🫘',
  'paleo-reset': '🥩', 'low-carb-lean': '🥑', 'keto-lean': '🧀',
};
export function mealTopState(data: MealDiscoverData) {
  if (data.active && visibleMealPlans(data.plans, data.teen).some(p => p.slug === data.active?.slug)) return 'active';
  return mealDiscoverMatches(data) ? 'match' : 'quiz';
}
export function mealMatchReasons(why: string[], p: MealPlan) {
  return why.filter(w => w !== mealDietLabel(p)).slice(0, 2).join(' · ');
}
export const mealMatchButton = (count: number) => count > 1 ? `See all ${count} matches` : 'Browse meal plans';
export function mealDiscoverRow(data: MealDiscoverData) {
  const plans = visibleMealPlans(data.plans, data.teen);
  const best = data.active ? null : mealDiscoverMatches(data)?.best.plan.slug;
  return { plans: best ? [...plans.filter(p => p.slug === best), ...plans.filter(p => p.slug !== best)] : plans, best };
}
export function searchMealPlans(plans: DiscoverMealPlan[], q: string, teen: boolean) {
  const needle = q.trim().toLowerCase();
  return needle ? visibleMealPlans(plans, teen).filter(p => `${p.name} ${mealDietLabel(p)} ${mealGoalLine(p.goals)}`.toLowerCase().includes(needle)) : [];
}
export const mealSearchSeeAll = (count: number, expanded: boolean) => !expanded && count > 3;
export function activeMealToday(data: MealDiscoverData, today: string) {
  const plan = visibleMealPlans(data.plans, data.teen).find(p => p.slug === data.active?.slug);
  if (!plan || !data.active) return null;
  const position = planToday(data.active.startedOn, today, plan.weeks);
  const dinner = plan.dinners.find(d => d.week === position.week && d.day === position.day)?.label ?? '';
  return { plan, ...position, dinner };
}