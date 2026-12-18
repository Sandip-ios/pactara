import { MEAL_DIETS, matchMealPlans, mealAnswersFrom, type MealPlan, type PlanAnswersRow } from './meal-quiz';
import { planToday } from './meal-plans/plan-view';

export type DiscoverMealPlan = MealPlan & {
  /** Left out for under-18 viewers. */
  averages?: { kcal: number; protein: number };
  dinners: { week: number; day: number; label: string }[];
};
export type MealDiscoverData = {
  plans: DiscoverMealPlan[];
  teen: boolean;
  answers: PlanAnswersRow;
  active: { slug: string; startedOn: string } | null;
  /** The active plan's breakfast, lunch and dinner names, for Discover's Today's meals card. */
  activeMeals?: { week: number; day: number; slot: 'breakfast' | 'lunch' | 'dinner'; label: string }[];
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
export const mealCalories = (p: DiscoverMealPlan) => (p.averages?.kcal ?? 0).toLocaleString('en-US');
export const mealCaloriesLine = (p: DiscoverMealPlan) => (p.averages ? `about ${mealCalories(p)} cal · ${p.averages.protein} g protein a day` : '');
export { mealPlanTone, MEAL_PLAN_EMOJI } from './meal-plan-art';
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
/** Today's breakfast, lunch and dinner on the active plan; a slot the plan leaves empty is left out. */
export function activeMealsToday(data: MealDiscoverData, today: string) {
  const active = activeMealToday(data, today);
  if (!active) return null;
  const meals = (['breakfast', 'lunch', 'dinner'] as const).flatMap(slot => {
    const hit = (data.activeMeals ?? []).find(m => m.slot === slot && m.week === active.week && m.day === active.day);
    return hit ? [{ slot, title: slot.charAt(0).toUpperCase() + slot.slice(1), label: hit.label }] : [];
  });
  return { plan: active.plan, week: active.week, day: active.day, meals };
}
export const MEAL_GOAL_CHIPS = [
  { key: 'lose-fat', label: 'Lose fat' }, { key: 'build-muscle', label: 'Build muscle' },
  { key: 'eat-healthier', label: 'Eat healthier' }, { key: 'fuel-training', label: 'Fuel training' },
] as const;
/** Goal chips that at least one visible plan carries, in a fixed order. */
export function mealGoalChips(plans: readonly Pick<MealPlan, 'goals'>[]) {
  return MEAL_GOAL_CHIPS.filter(c => plans.some(p => p.goals.includes(c.key)));
}
