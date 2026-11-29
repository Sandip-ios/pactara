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
