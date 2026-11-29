import type { SupabaseClient } from '@supabase/supabase-js';
import { loadMealPlans, loadPlanAnswers } from './plan-answers.server';
import { getMealPlanContent } from './meal-plans/content.server';
import { dailyAverages } from './meal-plans/plan-view';
import { visibleMealPlans, type DiscoverMealPlan, type MealDiscoverData } from './meal-discover';

export async function loadMealDiscover(context: { supabase: SupabaseClient; userId: string }): Promise<MealDiscoverData> {
  const [plans, prefs, mine] = await Promise.all([
    loadMealPlans(context), loadPlanAnswers(context),
    context.supabase.from('member_meal_plans').select('plan_slug,started_on').eq('user_id', context.userId).maybeSingle(),
  ]);
  if (mine.error) throw new Error('Could not load your meal plan');
  const summaries: DiscoverMealPlan[] = [];
  for (const p of visibleMealPlans(plans, prefs.teen)) {
    const content = getMealPlanContent(p.slug);
    if (!content) continue;
    const { kcal, protein } = dailyAverages(content);
    summaries.push({ ...p, ...(prefs.teen ? {} : { averages: { kcal, protein } }), dinners: content.entries.filter(e => e.slot === 'dinner').map(({ week, day, label }) => ({ week, day, label })) });
  }
  return { plans: summaries, ...prefs, active: mine.data ? { slug: mine.data.plan_slug, startedOn: mine.data.started_on } : null };
}