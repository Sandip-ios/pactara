import { describe, expect, it } from 'vitest';
import catalog from '../meal-plans/catalog.json';
import { dailyAverages } from '../meal-plans/plan-view';
import type { MealPlanContent } from '../meal-plans/types';
import { EMPTY_PLAN_ANSWERS } from '../meal-quiz';
import { activeMealToday, mealCalories, mealPlanTone, mealDiscoverMatches, mealDiscoverRow, mealGoalLine, mealMatchButton, mealMatchReasons, mealSearchSeeAll, mealTopState, searchMealPlans, visibleMealPlans, type DiscoverMealPlan, type MealDiscoverData } from '../meal-discover';

const plans: DiscoverMealPlan[] = (catalog as unknown as MealPlanContent[]).map(p => ({
  slug: p.slug, name: p.name, coverUrl: null, weeks: p.weeks, daysPerWeek: p.days_per_week,
  goals: p.goals, diets: p.diets, primaryDiet: p.primary_diet, freeFrom: p.free_from,
  freeFromWithSwaps: p.free_from_with_swaps, ingredients: p.ingredients, rhythms: p.rhythms,
  tags: p.tags, sortOrder: p.sort_order, averages: dailyAverages(p),
  dinners: p.entries.filter(e => e.slot === 'dinner').map(({ week, day, label }) => ({ week, day, label })),
}));
const data = (patch: Partial<MealDiscoverData> = {}): MealDiscoverData => ({
  plans, teen: false, active: null, answers: { ...EMPTY_PLAN_ANSWERS }, ...patch,
});
const saved = { ...EMPTY_PLAN_ANSWERS, diet: 'classic', meal_goal: 'lose-fat', allergies: [], restrictions: [], dislikes: [], meal_rhythm: '3-meals-snacks' };
describe('Discover meal plan rules', () => {
  it('formats calorie values with US thousands separators without changing grams', () => {
    const p = plans[0];
    if (!p) throw new Error('Missing catalog plan');
    expect(mealCalories({ ...p, averages: { kcal: 1790, protein: 130 } })).toBe('1,790');
    expect(mealCalories({ ...p, averages: { kcal: 2660, protein: 198 } })).toBe('2,660');
  });
  it('cycles five plan tones by catalog order independently of diet and display position', () => {
    const p = plans[0];
    if (!p) throw new Error('Missing catalog plan');
    expect([1, 2, 3, 4, 5, 6].map(sortOrder => mealPlanTone({ ...p, sortOrder })))
      .toEqual(['green-yellow', 'peach-rose', 'blue-mint', 'lilac-rose', 'yellow-peach', 'green-yellow']);
    expect(mealPlanTone({ ...p, primaryDiet: 'vegan', sortOrder: 2 })).toBe('peach-rose');
  });
  it('shows the quiz, saved match, and active states with active taking precedence', () => {
    expect(mealTopState(data())).toBe('quiz');
    expect(mealTopState(data({ answers: { ...saved, meal_rhythm: null } }))).toBe('quiz');
    expect(mealTopState(data({ answers: saved }))).toBe('match');
    expect(mealTopState(data({ answers: saved, active: { slug: 'classic-lean', startedOn: '2026-11-23' } }))).toBe('active');
  });
  it('uses the existing matcher and distinguishes one and multiple matches', () => {
    const match = mealDiscoverMatches(data({ answers: saved }));
    expect(match?.best.plan.slug).toBe('classic-lean');
    expect(match?.also).toHaveLength(0);
    expect(mealMatchButton(1)).toBe('Browse meal plans');
    const classic = plans.find(p => p.slug === 'classic-lean');
    if (!classic) throw new Error('Missing catalog plan');
    const multiple = mealDiscoverMatches(data({ plans: [...plans, { ...classic, slug: 'second-classic-lean', sortOrder: 20 }], answers: saved }));
    expect(multiple?.also).toHaveLength(1);
    expect(mealMatchButton(2)).toBe('See all 2 matches');
  });
  it('moves the match first and removes FOR YOU when a plan is active', () => {
    const d = data({ answers: { ...saved, diet: 'vegan' } });
    expect(mealDiscoverRow(d).plans[0]?.slug).toBe('plant-protein');
    expect(mealDiscoverRow(d).best).toBe('plant-protein');
    expect(mealDiscoverRow({ ...d, active: { slug: 'classic-lean', startedOn: '2026-11-23' } }).best).toBeNull();
  });
  it('excludes teen Keto in the row, list, search and match even with stale Keto answers', () => {
    const d = data({ teen: true, answers: { ...saved, diet: 'keto' } });
    expect(visibleMealPlans(plans, true)).toHaveLength(14);
    expect(visibleMealPlans(plans, false)).toHaveLength(15);
    expect(mealDiscoverRow(d).plans.some(p => p.slug === 'keto-lean')).toBe(false);
    expect(searchMealPlans(plans, 'keto', true)).toEqual([]);
    expect(searchMealPlans(plans, 'keto', false).map(p => p.slug)).toEqual(['keto-lean']);
    expect(mealDiscoverMatches(d)).toBeNull();
  });
  it('searches name, way of eating and goals', () => {
    expect(searchMealPlans(plans, 'plant protein', false).map(p => p.slug)).toEqual(['plant-protein']);
    expect(searchMealPlans(plans, 'vegan', false)).toHaveLength(2);
    expect(searchMealPlans(plans, 'fuel training', false)).toHaveLength(5);
  });
  it('hides See all when all results are shown', () => {
    expect(mealSearchSeeAll(1, false)).toBe(false);
    expect(mealSearchSeeAll(3, false)).toBe(false);
    expect(mealSearchSeeAll(4, false)).toBe(true);
    expect(mealSearchSeeAll(4, true)).toBe(false);
  });
  it('uses sentence-case goal wording and removes repeated diet from reasons', () => {
    expect(mealGoalLine(['lose-fat', 'eat-healthier'])).toBe('Lose fat or eat healthier');
    expect(mealGoalLine(['build-muscle', 'fuel-training'])).toBe('Build muscle or fuel training');
    const p = plans.find(p => p.slug === 'classic-lean');
    if (!p) throw new Error('Missing catalog plan');
    expect(mealMatchReasons(['Lose fat', 'Classic', '3 meals + snacks'], p)).toBe('Lose fat · 3 meals + snacks');
  });
  it('reads tonight and week from the same day calculation as the plan page', () => {
    const d = data({ active: { slug: 'classic-lean', startedOn: '2026-11-23' } });
    const now = activeMealToday(d, '2026-11-28');
    expect(now?.week).toBe(1); expect(now?.day).toBe(6);
    expect(now?.dinner).toBe(plans[0]?.dinners.find(d => d.week === 1 && d.day === 6)?.label);
  });
});