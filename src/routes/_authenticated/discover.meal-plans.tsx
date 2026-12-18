import { PullToRefresh } from '@/components/PullToRefresh';
import { refetchKeys } from '@/lib/pull-to-refresh';
import { useQueryClient } from '@tanstack/react-query';
import { createFileRoute, Navigate, useNavigate } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useMealPlansFlag } from '@/hooks/use-meal-plans';
import { Button } from '@/components/ui/button';
import { DiscoverHeader, DiscoverListSkeleton } from '@/components/redesign/DiscoverBits';
import { MealPlanCard, useMealDiscover } from '@/components/redesign/DiscoverMealPlans';
import { MEAL_DISCOVER_DIETS, visibleMealPlans } from '@/lib/meal-discover';
import { MEAL_DIETS } from '@/lib/meal-quiz';
import { useOpenAtTop } from '@/lib/use-open-at-top';
export const Route = createFileRoute('/_authenticated/discover/meal-plans')({
  validateSearch: (s: Record<string, unknown>): { diet?: string } => typeof s['diet'] === 'string' && MEAL_DISCOVER_DIETS.includes(s['diet']) ? { diet: s['diet'] } : {},
  head: () => ({ meta: [
    { title: 'Meal plans · Discover · Pactara' },
    { name: 'description', content: 'Browse four-week Pactara meal plans by your way of eating.' },
    { property: 'og:title', content: 'Meal plans · Discover · Pactara' },
    { property: 'og:description', content: 'Meals, recipes and groceries for your way of eating.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }), component: MealPlansRoute,
});
function MealPlansRoute() {
  const flag = useMealPlansFlag();
  if (!flag.ready) return null;
  return flag.enabled ? <MealPlansList /> : <Navigate to="/discover" replace />;
}
function MealPlansList() {
  const queryClient = useQueryClient();
  const scroll = useOpenAtTop();
  const query = useMealDiscover();
  const navigate = useNavigate({ from: '/discover/meal-plans' });
  const { diet = 'all' } = Route.useSearch();
  const teen = query.data?.teen ?? true;
  const chosen = teen && diet === 'keto' ? 'all' : diet;
  const chips = useRef<HTMLDivElement>(null);
  useEffect(() => { chips.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [chosen]);
  const list = visibleMealPlans(query.data?.plans ?? [], teen).filter(p => chosen === 'all' || p.primaryDiet === chosen);
  return <div ref={scroll} data-scroll-root className="redesign-step3 p5-discover p5-sub fixed inset-0 overflow-y-auto overscroll-none">
    <DiscoverHeader title="Meal plans" />
    <PullToRefresh scrollRef={scroll} onRefresh={() => refetchKeys(queryClient, [['meal-discover'], ['plan-answers']])}>
    <div ref={chips} className="p5-rail p5-goal-rail" aria-label="Way of eating">{MEAL_DISCOVER_DIETS.filter(d => !teen || d !== 'keto').map(d => <Button variant="ghost" key={d} aria-pressed={chosen === d} className={`p5-chip ${chosen === d ? 'p5-purple' : 'p5-white'}`} onClick={() => void navigate({ search: d === 'all' ? {} : { diet: d }, replace: true })}>{d === 'all' ? 'All' : MEAL_DIETS.find(o => o.value === d)?.label}</Button>)}</div>
    <p className="px-4 pb-3 text-[13px] text-[var(--new-disabled-text)]">{list.length} plans</p>
    <div className="md-list">{query.isPending ? <DiscoverListSkeleton /> : query.isError ? <div className="p5-error" role="alert"><strong>Couldn't load meal plans</strong><Button variant="ghost" className="p5-link ml-3" onClick={() => void query.refetch()}>Try again</Button></div> : list.map(p => <MealPlanCard plan={p} key={p.slug} full nutrition={!teen} />)}</div>
    </PullToRefresh>
  </div>;
}