import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useNavigate } from '@tanstack/react-router';
import { ChevronRight, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { usePlanAnswers } from '@/hooks/use-meal-plans';
import { getMealDiscover } from '@/lib/meal-discover.functions';
import {
  activeMealToday, mealCalories, mealCaloriesLine, mealDietLabel, mealDiscoverMatches, mealDiscoverRow,
  mealGoalLine, mealMatchButton, mealMatchReasons, mealSearchSeeAll, mealTopState,
  searchMealPlans, type DiscoverMealPlan, type MealDiscoverData,
} from '@/lib/meal-discover';
import { localToday } from '@/lib/meal-plans/plan-view';
import { mealPlanArt } from '@/lib/meal-plan-art';
import { DiscoverListSkeleton } from './DiscoverBits';
import './discover-meal-plans.css';

export function useMealDiscover(enabled = true) {
  const fn = useServerFn(getMealDiscover);
  const answers = usePlanAnswers(enabled);
  const query = useQuery({ queryKey: ['meal-discover'], queryFn: () => fn(), enabled });
  return { ...query, data: query.data ? { ...query.data, ...(answers.data ?? {}) } : undefined };
}
export function MealPlanEmoji({ plan, hero = false }: { plan: DiscoverMealPlan; hero?: boolean }) {
  const art = mealPlanArt(plan);
  return <span aria-hidden className={`md-emoji ${hero ? 'md-hero' : 'md-tile'}`} data-meal-tone={art.tone}><span className="md-emoji-glyph">{art.emoji}</span></span>;
}
type SectionTopCardProps =
  | { state: 'quiz'; title: string; subtitle: string; onOpen: () => void }
  | { state: 'active'; label: string; image: ReactNode; name: string; subtitle: string; onOpen: () => void; quizTaken: boolean; onQuiz: () => void }
  | { state: 'match'; label: string; ariaLabel: string; image: ReactNode; name: string; subtitle: string; why: string; secondaryLabel: string; onOpen: () => void; onRetake: () => void; onSecondary: () => void };

/** Workout and meal sections share the same quiz, match and active panel layout. */
export function PlanSectionTopCard(props: SectionTopCardProps) {
  if (props.state === 'quiz') return <Button variant="ghost" className="p5-card md-quiz" onClick={props.onOpen}><Sparkles className="size-[22px]! shrink-0 text-[var(--new-purple)]" /><span className="min-w-0 flex-1"><strong className="block text-[16px] font-extrabold">{props.title}</strong><span className="p5-meta block">{props.subtitle}</span></span><ChevronRight /></Button>;
  if (props.state === 'active') return <div className="p5-card p5-active-card md-active flex-col rounded-[16px] px-3 pt-[10px] pb-3">
    <div className="flex items-center justify-between gap-2"><span className="md-kicker">{props.label}</span><Button variant="ghost" className="p5-link -my-2 min-h-10 text-[13px]" onClick={props.onQuiz}>{!props.quizTaken && <Sparkles className="size-[14px]!" aria-hidden />}{props.quizTaken ? 'Retake quiz' : 'Take the quiz'}</Button></div>
    <Button variant="ghost" className="md-match-row items-center" style={{ margin: '4px 0 0' }} onClick={props.onOpen}>{props.image}<span className="min-w-0 flex-1"><strong className="p5-title block">{props.name}</strong><span className="p5-small block">{props.subtitle}</span></span><ChevronRight className="shrink-0" /></Button>
  </div>;
  return <section className="md-match" aria-label={props.ariaLabel}>
    <div className="flex items-center justify-between"><span className="md-kicker">{props.label}</span><Button variant="ghost" className="p5-link min-h-10 text-[13px]" onClick={props.onRetake}>Retake quiz</Button></div>
    <Button variant="ghost" className="md-match-row" onClick={props.onOpen}>{props.image}<span className="min-w-0 flex-1"><strong className="p5-title block">{props.name}</strong><span className="p5-meta block">{props.subtitle}</span>{props.why && <span className="md-why">{props.why}</span>}</span><ChevronRight className="shrink-0" /></Button>
    <div className="grid grid-cols-2 gap-2"><Button className="p5-purple md-match-button" onClick={props.onOpen}>See plan</Button><Button variant="ghost" className="p5-white md-match-button md-secondary" onClick={props.onSecondary}>{props.secondaryLabel}</Button></div>
  </section>;
}
/** nutrition comes from the server's canSeeNutrition result (Discover's teen flag). */
export function MealPlanCard({ plan, forYou = false, full = false, nutrition }: { plan: DiscoverMealPlan; forYou?: boolean; full?: boolean; nutrition: boolean }) {
  const navigate = useNavigate();
  return <Button variant="ghost" className={`p5-card p5-plan-card md-plan-card${full ? ' md-full-card' : ''}`} onClick={() => void navigate({ to: '/meal-plans/$slug', params: { slug: plan.slug } })}>
    <MealPlanEmoji plan={plan} hero />
    {forYou && <span className="md-for-you">FOR YOU</span>}
    <span className="p5-card-body block px-[14px] pt-3 pb-[14px]">
      <strong className="p5-title block">{plan.name}</strong>
      <span className="p5-meta block">{mealDietLabel(plan)} · {mealGoalLine(plan.goals)}</span>
      {nutrition && <span className="p5-small block">{mealCaloriesLine(plan)}</span>}
    </span>
  </Button>;
}
export function MealPlanTopCard({ data }: { data: MealDiscoverData }) {
  const navigate = useNavigate();
  const openQuiz = (step: number) => void navigate({ to: '/find-meal-plan', search: { step } });
  const browse = () => void navigate({ to: '/discover/meal-plans' });
  const state = mealTopState(data);
  const active = activeMealToday(data, localToday());
  if (state === 'active' && active) return <PlanSectionTopCard state="active" label="YOUR MEAL PLAN" image={<MealPlanEmoji plan={active.plan} />} name={active.plan.name} subtitle={`Week ${active.week} of 4 · Tonight: ${active.dinner}`} onOpen={() => void navigate({ to: '/meal-plans/$slug', params: { slug: active.plan.slug } })} quizTaken={!!(data.answers.meal_goal && data.answers.meal_rhythm && data.answers.dislikes != null)} onQuiz={() => void navigate({ to: '/find-meal-plan', search: { step: 1, goal: data.answers.meal_goal ?? undefined } })} />;
  const match = mealDiscoverMatches(data);
  const best = data.plans.find(p => p.slug === match?.best.plan.slug);
  if (state === 'match' && match && best) {
    const count = 1 + match.also.length;
    const open = () => void navigate({ to: '/meal-plans/$slug', params: { slug: best.slug } });
    return <PlanSectionTopCard state="match" label="YOUR MEAL MATCH" ariaLabel="Your meal match" image={<MealPlanEmoji plan={best} />} name={best.name} subtitle={data.teen ? mealDietLabel(best) : `${mealDietLabel(best)} · about ${mealCalories(best)} cal a day`} why={mealMatchReasons(match.best.why, best)} secondaryLabel={mealMatchButton(count)} onOpen={open} onRetake={() => openQuiz(1)} onSecondary={count > 1 ? () => openQuiz(6) : browse} />;
  }
  return <PlanSectionTopCard state="quiz" title="Find your meal plan" subtitle="5 quick questions about how you eat" onOpen={() => openQuiz(1)} />;
}
export function DiscoverMealPlansSection() {
  const query = useMealDiscover();
  const navigate = useNavigate();
  const row = query.data ? mealDiscoverRow(query.data) : null;
  return <section aria-label="Meal plans">
    <div className="p5-heading"><div><h2>Meal plans</h2><p>4 weeks of meals, recipes and groceries</p></div><Button variant="ghost" className="p5-link shrink-0 text-[14px]" onClick={() => void navigate({ to: '/discover/meal-plans' })}>See all <ChevronRight /></Button></div>
    <div className="px-4 mb-3">{query.isError ? <div className="p5-error" role="alert"><strong>Couldn't load meal plans</strong><Button variant="ghost" className="p5-link ml-3" onClick={() => void query.refetch()}>Try again</Button></div> : query.data ? <MealPlanTopCard data={query.data} /> : <DiscoverListSkeleton n={1} />}</div>
    <div className="p5-rail">{row?.plans.map(p => <MealPlanCard key={p.slug} plan={p} forYou={row.best === p.slug} nutrition={!query.data?.teen} />)}</div>
  </section>;
}
export function DiscoverMealPlanSearch({ q }: { q: string }) {
  const query = useMealDiscover();
  const [expanded, setExpanded] = useState(false);
  const [previous, setPrevious] = useState(q);
  if (previous !== q) { setPrevious(q); setExpanded(false); }
  const navigate = useNavigate();
  const results = searchMealPlans(query.data?.plans ?? [], q, query.data?.teen ?? true);
  if (!results.length) return null;
  return <div className="p5-white" aria-label="Meal plan search results"><div className="p5-group-heading"><h2>MEAL PLANS</h2>{mealSearchSeeAll(results.length, expanded) && <Button variant="ghost" className="p5-link text-[13px]" onClick={() => setExpanded(true)}>See all {results.length}</Button>}</div>
    {results.slice(0, expanded ? undefined : 3).map(p => <div className="p5-result" key={p.slug}><Button variant="ghost" className="p5-result-main" onClick={() => void navigate({ to: '/meal-plans/$slug', params: { slug: p.slug } })}><MealPlanEmoji plan={p} /><span className="min-w-0 flex-1"><strong className="block">{p.name}</strong><small>{mealDietLabel(p)} · {mealGoalLine(p.goals)}</small>{!query.data?.teen && <small>{mealCaloriesLine(p)}</small>}</span><ChevronRight /></Button></div>)}
  </div>;
}