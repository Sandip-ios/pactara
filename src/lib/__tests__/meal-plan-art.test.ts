import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { mealPlanArt, MEAL_PLAN_EMOJI, MEAL_PLAN_GRADIENT_COLORS } from '../meal-plan-art';
import { DIET_EMOJI } from '../meal-plans/plan-view';
import { MEAL_PLAN_CATALOG } from '../meal-plans/content.server';
import { OG_EMOJI_PNG } from '../meal-plans/og-emoji.server';

const expected = [
  ['classic-lean', '🥗', 'green-yellow'], ['classic-build', '🍗', 'peach-rose'],
  ['classic-everyday', '🍲', 'blue-mint'], ['classic-fuel', '🍚', 'lilac-rose'],
  ['flexi-protein', '🥙', 'yellow-peach'], ['flexi-balance', '🥦', 'green-yellow'],
  ['pescatarian-protein', '🐟', 'peach-rose'], ['pescatarian-balance', '🍤', 'blue-mint'],
  ['veggie-protein', '🥕', 'lilac-rose'], ['veggie-balance', '🥘', 'yellow-peach'],
  ['plant-protein', '🌱', 'green-yellow'], ['plant-balance', '🫘', 'peach-rose'],
  ['paleo-reset', '🥩', 'blue-mint'], ['low-carb-lean', '🥑', 'lilac-rose'],
  ['keto-lean', '🧀', 'yellow-peach'],
] as const;

describe('shared meal plan artwork', () => {
  it.each(expected)('%s retains its Discover emoji and tone in both DTO shapes', (slug, emoji, tone) => {
    const plan = MEAL_PLAN_CATALOG.find(p => p.slug === slug);
    if (!plan) throw new Error(`Missing catalog plan: ${slug}`);
    expect(mealPlanArt(plan)).toEqual({ emoji, tone });
    expect(mealPlanArt({ slug, primaryDiet: plan.primary_diet, sortOrder: plan.sort_order })).toEqual({ emoji, tone });
  });
  it('falls back to primary diet, then salad', () => {
    expect(mealPlanArt({ slug: 'new-plan', primaryDiet: 'pescatarian', sortOrder: 2 })).toEqual({ emoji: '🐟', tone: 'peach-rose' });
    expect(mealPlanArt({ slug: 'new-plan', primaryDiet: null, sortOrder: 1 })).toEqual({ emoji: '🥗', tone: 'green-yellow' });
  });
  it.each([...new Set([...Object.values(MEAL_PLAN_EMOJI), ...Object.values(DIET_EMOJI)])])('%s has a valid bundled OG PNG', emoji => {
    const png = OG_EMOJI_PNG[emoji];
    expect(png).toBeTruthy();
    if (!png) throw new Error(`Missing OG emoji: ${emoji}`);
    const bytes = Buffer.from(png, 'base64');
    expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(bytes.readUInt32BE(16)).toBe(340);
    expect(bytes.readUInt32BE(20)).toBe(340);
  });
  it('exports the same gradient endpoints as the screen tokens', () => {
    const css = readFileSync('src/styles.css', 'utf8');
    for (const [tone, colors] of Object.entries(MEAL_PLAN_GRADIENT_COLORS)) {
      const token = tone === 'green-yellow' ? '--new-meal-hero' : `--new-meal-hero-${tone}`;
      expect(css).toContain(`${token}: linear-gradient(160deg, ${colors[0]} 0%, ${colors[1]} 100%)`);
    }
  });
});