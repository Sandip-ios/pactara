import { describe, expect, it } from 'vitest';
import { canSeeNutrition } from '../meals';
import { fruitLine, mealLine } from '../meal-plans/plan-view';
import { mealDaySubtext } from '../meal-plans/week-view';

const today = new Date(2026, 10, 29);
describe('who can see nutrition numbers', () => {
  it('hides them from a 15-year-old, shows them on the 18th birthday and without a birthday', () => {
    expect(canSeeNutrition('2011-06-01', today)).toBe(false);
    expect(canSeeNutrition('2008-11-29', today)).toBe(true);
    expect(canSeeNutrition('2008-11-30', today)).toBe(false);
    expect(canSeeNutrition(null, today)).toBe(true);
  });
  it('meal rows and day subtitles drop the numbers with no dangling separators', () => {
    expect(mealLine({ time: '10 min', kcal: 420, protein_g: 30 }, false)).toBe('10 min');
    expect(mealLine({ time: '10 min', kcal: 420, protein_g: 30 })).toBe('10 min · 420 cal · 30 g protein');
    expect(fruitLine(false)).toBe('');
    const plan = { entries: [], recipes: [] } as unknown as Parameters<typeof mealDaySubtext>[0];
    expect(mealDaySubtext(plan, 1, 1, null, '2026-11-30', '2026-11-29', [], false)).toBe('0 meals');
  });
});

describe('server payloads for a 15-year-old', () => {
  const NUMBER_KEYS = /"(kcal|protein_g|carbs_g|fat_g|net_carbs_g|averages|calories|protein|carbs|fat|nutrition|totals)"/;
  const fakeContext = (birthday: string | null) => {
    const row = (data: unknown) => { const q: Record<string, unknown> = {}; for (const m of ['select', 'eq', 'order']) q[m] = () => q; q['maybeSingle'] = async () => ({ data, error: null }); q['then'] = (ok: (v: unknown) => unknown) => ok({ data: [{ slug: 'classic-lean', name: 'Classic Lean', cover_url: null, weeks: 4, days_per_week: 7, goals: ['build-muscle'], diets: ['classic'], primary_diet: 'classic', free_from: [], free_from_with_swaps: [], ingredients: [], rhythms: [], tags: [], sort_order: 1 }], error: null }); return q; };
    return { userId: 'u1', supabase: {
      rpc: async (fn: string) => ({ data: fn === 'get_my_app_prefs' ? [{ birthday }] : [], error: null }),
      from: () => row(null),
    } } as never;
  };

  it('meal plan page (days and recipes) carries no calorie or macro field for a teen, and keeps them for an adult', async () => {
    const { loadMealPlanPage } = await import('../meal-plans/meal-plan-page.server');
    const teen = await loadMealPlanPage(fakeContext('2011-06-01'), 'classic-lean');
    expect(teen?.canSeeNutrition).toBe(false);
    expect(teen?.plan.recipes.length).toBeGreaterThan(0);
    expect(JSON.stringify(teen)).not.toMatch(NUMBER_KEYS);
    const adult = await loadMealPlanPage(fakeContext('1990-01-01'), 'classic-lean');
    expect(JSON.stringify(adult)).toMatch(/"kcal"/);
  });

  it('Discover meal data carries no averages for a teen', async () => {
    const { loadMealDiscover } = await import('../meal-discover.server');
    const teen = await loadMealDiscover(fakeContext('2011-06-01'));
    expect(teen.plans.length).toBeGreaterThan(0);
    expect(JSON.stringify(teen)).not.toMatch(NUMBER_KEYS);
    const adult = await loadMealDiscover(fakeContext('1990-01-01'));
    expect(adult.plans[0]?.averages?.kcal).toBeGreaterThan(0);
  });
});
