import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowRight, ChevronRight, Dumbbell, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PullToRefresh } from "@/components/PullToRefresh";
import { refetchKeys } from "@/lib/pull-to-refresh";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";
import type { Plan } from "@/lib/workout-plans";
import type { MyActivePlan } from "@/lib/plans.functions";
import { matchPlans } from "@/lib/plan-quiz";
import { listMyGroups } from "@/lib/groups.functions";
import { weeklyTarget } from "@/lib/streak-rules";
import { quizSearchFor, type SavedQuiz } from "@/lib/plan-quiz-saved";
import { discoverCardMatch } from "@/lib/new-quiz";
import { coverThumb } from "@/lib/plan-filters";
import { useMyPlans, usePlans } from "@/components/plans/PlanBits";
import { useSavedQuiz } from "@/components/plans/QuizMatchCard";
import { NEW_GOAL_CHIPS, plansForGoal, planGearLevelLine, type GoalChip } from "@/lib/new-discover";
import { getDiscoverPlanStarts } from "@/lib/discover-page.functions";
import { getDiscoverWorkouts } from "@/lib/discover-workouts.functions";
import type { DiscoverCard } from "@/lib/discover-workouts";
import {
  DISCOVER_TABS, heroCards, heroState, openingTab, planProgress, topPlanRows,
  type DiscoverTabKey, type HeroCard,
} from "@/lib/discover-for-you";
import {
  activeMealsToday, mealCalories, mealDietLabel, mealDiscoverMatches, mealDiscoverRow, mealGoalChips,
  mealTopState, type DiscoverMealPlan, type MealDiscoverData,
} from "@/lib/meal-discover";
import { localToday } from "@/lib/meal-plans/plan-view";
import { mealPlanArt } from "@/lib/meal-plan-art";
import { dailyStoryMeta, type DailyStoryCard } from "@/lib/daily-workout";
import { DAILY_WORKOUT_COVER_FALLBACK } from "@/lib/daily-workout-cover";
import { useActiveWorkout } from "@/lib/active-workout";
import { useStartWorkout } from "@/components/workout/useStartWorkout";
import { useDailyStories } from "./home/useDailyStories";
import { DailyWorkoutViewer } from "./home/DailyWorkoutViewer";
import { useMealDiscover } from "./DiscoverMealPlans";
import { DiscoverMealsRow } from "./DiscoverMeals";
import { DiscoverError, DiscoverImage } from "./DiscoverBits";
import { DiscoverSearch } from "./DiscoverSearch";
import { DiscoverWorkoutSheet } from "./DiscoverWorkoutSheet";
import { newToast } from "./new-toast";

/** Survives leaving Discover and coming back in the same session: the open tab, each tab's scroll and the chips. */
const memory: { tab: DiscoverTabKey; scroll: Partial<Record<DiscoverTabKey, number>>; planChip: string; mealGoal: string } = {
  tab: "foryou", scroll: {}, planChip: "all", mealGoal: "all",
};

/** Discover's muscle tiles, in this order (Home's story groups). */
const MUSCLE_TILES = ["legs", "push", "pull", "full", "glutes", "core"] as const;
/** Plan chips: the goal chips plus Gym; a chip with no plan behind it is left out. */
const PLAN_CHIPS: GoalChip[] = NEW_GOAL_CHIPS.flatMap((c) => (c.key === "home" ? [c, { key: "gym", label: "Gym", filters: { equipment: ["gym"] } }] : [c]));
const REFRESH_KEYS = [["plans"], ["my-plans"], ["plan-quiz"], ["discover-plan-starts"], ["discover-workouts"], ["my-groups"], ["meal-discover"], ["plan-answers"], ["discover-meals"], ["daily-workout"]];

const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const gearLine = (p: Pick<Plan, "gearShort" | "gear">) => sentence(p.gearShort ?? (p.gear.length ? p.gear.join(" · ") : "No equipment"));
const planMeta = (p: Pick<Plan, "weeks" | "daysPerWeek" | "minutes">) => `${p.weeks} weeks · ${p.daysPerWeek} days a week · ${p.minutes} min`;

export function NewDiscover({ urlTab }: { urlTab?: string | undefined }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const navigate = useNavigate();
  const mealFlag = useMealPlansFlag();
  const mealsOn = mealFlag.enabled;
  const scroll = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<DiscoverTabKey>(() => openingTab(urlTab, memory.tab));
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [opened, setOpened] = useState<DiscoverCard | null>(null);
  const [storyKey, setStoryKey] = useState<string | null>(null);
  const [planChip, setPlanChip] = useState(memory.planChip);
  const [mealGoal, setMealGoal] = useState(memory.mealGoal);

  const plans = usePlans();
  const mine = useMyPlans();
  const quiz = useSavedQuiz();
  const starts = useQuery({ queryKey: ["discover-plan-starts"], queryFn: () => getDiscoverPlanStarts() });
  const meal = useMealDiscover(mealsOn);
  const stories = useDailyStories();
  const communityFn = useServerFn(getDiscoverWorkouts);
  const community = useQuery({
    queryKey: ["discover-workouts", "community"],
    queryFn: () => communityFn({ data: { muscle: "all", q: "", offset: 0, community: true } }),
    staleTime: 30_000,
    enabled: tab === "workouts",
  });
  const activeWorkout = useActiveWorkout();
  const starter = useStartWorkout();
  const [starting, setStarting] = useState(false);

  const all = plans.data ?? [];
  const active = mine.data?.active ?? null;
  const activePlan = active ? (all.find((p) => p.slug === active.slug) ?? null) : null;
  const workoutMatch = useWorkoutMatch(quiz.data ?? null, all);
  const matchSlug = workoutMatch ? discoverCardMatch(workoutMatch, active?.slug).plan.slug : null;

  /* ---------- remembered tab and scroll ---------- */
  // The spot to put back once the tab's content is tall enough; null once done or the person scrolls.
  const restore = useRef<number | null>(memory.scroll[tab] ?? 0);
  const touched = useRef(false);
  const applyRestore = () => {
    const el = scroll.current;
    if (!el || restore.current === null) return;
    el.scrollTop = restore.current;
    if (Math.abs(el.scrollTop - restore.current) < 2) restore.current = null;
  };
  useLayoutEffect(applyRestore);
  useLayoutEffect(() => {
    memory.tab = tab;
  }, [tab]);
  // The router copies the previous screen's scroll onto this one after it renders; put ours back.
  useLayoutEffect(
    () =>
      router.subscribe("onRendered", () => {
        if (touched.current) return;
        restore.current = memory.scroll[memory.tab] ?? 0;
        applyRestore();
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [router],
  );
  const stopRestore = () => { touched.current = true; restore.current = null; };
  const pickTab = (next: DiscoverTabKey) => {
    if (next === tab) { scroll.current?.scrollTo({ top: 0, behavior: "smooth" }); return; }
    memory.tab = next;
    restore.current = memory.scroll[next] ?? 0;
    setTab(next);
  };
  const openSearch = () => { restore.current = 0; setSearching(true); };
  const closeSearch = () => { setQuery(""); restore.current = memory.scroll[tab] ?? 0; setSearching(false); };

  const openPlan = (slug: string) => void navigate({ to: "/plans/$slug", params: { slug } });
  const openMealPlan = (slug: string) => void navigate({ to: "/meal-plans/$slug", params: { slug } });
  const startPlan = async () => {
    if (activeWorkout) { await navigate({ to: "/workout/log" }); return; }
    if (!activePlan || !active || starting) return;
    setStarting(true);
    try {
      await starter.startPlan(activePlan, active, { week: active.currentWeek, day: active.nextDay });
    } catch {
      newToast("Couldn't start the workout. Try again.");
    } finally {
      setStarting(false);
    }
  };

  const tiles = muscleTiles(stories, setStoryKey);

  return (
    <div
      ref={scroll}
      data-scroll-root
      className={`redesign-step3 p5-discover dx-page fixed inset-0 overflow-y-auto overscroll-none${searching ? " dx-searching" : ""}`}
      onScroll={(e) => { if (!searching && restore.current === null) memory.scroll[tab] = e.currentTarget.scrollTop; }}
      onTouchStart={stopRestore}
      onWheel={stopRestore}
    >
      {/* Keeps scrolled content from showing under the status bar. */}
      <div className="dx-cover" aria-hidden />
      {searching ? (
        <>
          <header className="p5-white px-4 pb-[14px] pt-new-top">
            <div className="flex items-center gap-3">
              <label className="p5-search p5-search-open">
                <Search size={18} />
                <input
                  autoFocus
                  placeholder="Exercises, workouts, plans, meals, people"
                  aria-label="Exercises, workouts, plans, meals, people"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") window.dispatchEvent(new Event("discover-search-submit")); }}
                />
                {query && (
                  <Button variant="ghost" className="p5-icon -mr-3" aria-label="Clear search" onClick={() => setQuery("")}><X /></Button>
                )}
              </label>
              <Button variant="ghost" className="p5-link" onClick={closeSearch}>Cancel</Button>
            </div>
          </header>
          <DiscoverSearch query={query} onQuery={setQuery} plans={all} onWorkout={setOpened} />
        </>
      ) : (
        <>
          <header className="flex items-center justify-between gap-3 px-4 pb-3 pt-new-top">
            <h1 className="min-w-0 truncate text-[30px] font-extrabold leading-[36px] tracking-[-0.6px]">Discover</h1>
            <button type="button" className="dx-search-btn" aria-label="Search" onClick={openSearch}><Search size={20} aria-hidden /></button>
          </header>
          <div className="dx-tabs" role="tablist" aria-label="Discover">
            {DISCOVER_TABS.map((t) => (
              <button key={t.key} type="button" role="tab" id={`dx-tab-${t.key}`} aria-selected={tab === t.key} aria-controls="dx-panel" className="dx-tab" onClick={() => pickTab(t.key)}>
                {t.label}
              </button>
            ))}
          </div>
          <PullToRefresh scrollRef={scroll} onRefresh={() => refetchKeys(queryClient, REFRESH_KEYS)}>
            <div id="dx-panel" role="tabpanel" aria-labelledby={`dx-tab-${tab}`} className="pt-1">
              {tab === "foryou" && (
                <>
                  <Hero
                    loading={plans.isPending || mine.isPending || quiz.isPending || !mealFlag.ready || (mealsOn && meal.isPending)}
                    mealsOn={mealsOn}
                    active={active}
                    activePlan={activePlan}
                    saved={quiz.data ?? null}
                    matchPlan={workoutMatch ? discoverCardMatch(workoutMatch, null).plan : null}
                    meal={mealsOn ? (meal.data ?? null) : null}
                    startLabel={activeWorkout ? "Resume" : "Start"}
                    starting={starting}
                    onStart={() => void startPlan()}
                    openPlan={openPlan}
                    openMealPlan={openMealPlan}
                  />
                  {tiles && (
                    <section aria-label="Train by muscle">
                      <SectionHead title="Train by muscle" onAll={() => void navigate({ to: "/discover/workouts" })} />
                      {tiles}
                    </section>
                  )}
                  <TopPlans plans={plans} starts={starts.data ?? {}} openPlan={openPlan} onAll={() => pickTab("plans")} />
                  {mealsOn && <MealPlansGrid query={meal} limit={4} title="Meal plans" onAll={() => pickTab("meals")} openMealPlan={openMealPlan} />}
                </>
              )}
              {tab === "plans" && (
                <PlansTab
                  plans={plans}
                  active={active}
                  matchSlug={active ? null : matchSlug}
                  chip={planChip}
                  onChip={(key) => { memory.planChip = key; setPlanChip(key); }}
                  openPlan={openPlan}
                />
              )}
              {tab === "meals" && (
                <>
                  {!mealFlag.ready ? (
                    <div className="dx-grid px-4 pt-3">{[0, 1, 2, 3].map((i) => <div key={i} className="p5-skeleton dx-meal-card animate-pulse" />)}</div>
                  ) : mealsOn ? (
                    <MealsTab query={meal} goal={mealGoal} onGoal={(key) => { memory.mealGoal = key; setMealGoal(key); }} openMealPlan={openMealPlan} />
                  ) : null}
                  <DiscoverMealsRow />
                </>
              )}
              {tab === "workouts" && (
                <>
                  {tiles && (
                    <section aria-label="By muscle">
                      <SectionHead title="By muscle" onAll={() => void navigate({ to: "/discover/workouts" })} />
                      {tiles}
                    </section>
                  )}
                  <section aria-label="From the community">
                    <SectionHead title="From the community" onAll={() => void navigate({ to: "/discover/workouts" })} />
                    <div className="flex flex-col gap-[10px] px-4">
                      {community.isError ? (
                        <DiscoverError kind="workouts" retry={() => void community.refetch()} />
                      ) : community.isPending ? (
                        [0, 1, 2].map((i) => <div key={i} className="p5-skeleton h-24 animate-pulse rounded-[20px]" />)
                      ) : community.data.items.length ? (
                        community.data.items.map((c) => <CommunityCard key={c.code} card={c} onOpen={() => setOpened(c)} />)
                      ) : (
                        <p className="dx-note">No member workouts to show yet.</p>
                      )}
                    </div>
                  </section>
                </>
              )}
            </div>
          </PullToRefresh>
        </>
      )}
      {opened && <DiscoverWorkoutSheet card={opened} onClose={() => setOpened(null)} />}
      {stories.cards && stories.userId && storyKey !== null && (
        <DailyWorkoutViewer cards={stories.cards} openKey={storyKey} userId={stories.userId} today={stories.today} onOpenKey={setStoryKey} onClose={() => setStoryKey(null)} onPickToday={stories.pickToday} />
      )}
    </div>
  );
}

function SectionHead({ title, onAll }: { title: string; onAll?: () => void }) {
  return (
    <div className="dx-head">
      <h2 className="min-w-0 truncate">{title}</h2>
      {onAll && <button type="button" className="dx-all" onClick={onAll}>See all <ChevronRight size={16} aria-hidden /></button>}
    </div>
  );
}

/* --------------------------------- hero ---------------------------------- */

function Hero(p: {
  loading: boolean;
  mealsOn: boolean;
  active: MyActivePlan | null;
  activePlan: Plan | null;
  saved: SavedQuiz | null;
  matchPlan: Plan | null;
  meal: MealDiscoverData | null;
  startLabel: string;
  starting: boolean;
  onStart: () => void;
  openPlan: (slug: string) => void;
  openMealPlan: (slug: string) => void;
}) {
  const navigate = useNavigate();
  const rail = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const today = localToday();
  const mealToday = p.meal ? activeMealsToday(p.meal, today) : null;
  const mealMatch = p.meal ? mealDiscoverMatches(p.meal) : null;
  const mealBest = p.meal?.plans.find((x) => x.slug === mealMatch?.best.plan.slug) ?? null;
  const mealState = p.meal ? mealTopState(p.meal) : null;
  const cards = heroCards({
    workout: heroState(!!(p.active && p.activePlan), !!(p.saved && p.matchPlan)),
    meal: !p.meal ? null : mealState === "active" && mealToday ? "continue" : mealState === "match" && mealBest ? "match" : "quiz",
  });
  if (p.loading) {
    return (
      <div className="px-4" aria-label="Loading" aria-busy>
        <div className="p5-skeleton dx-hero-card animate-pulse" />
        <div className="h-11" />
      </div>
    );
  }
  const shown = cards[Math.min(index, cards.length - 1)];
  const workoutQuiz = () => void navigate(p.saved ? { to: "/find-plan", search: quizSearchFor(p.saved.answers, 1) } : { to: "/find-plan" });
  const mealQuiz = () => void navigate({ to: "/find-meal-plan", search: { step: 1 } });
  const follow = (card: HeroCard) => {
    if (card.link?.target === "plan" && p.active) p.openPlan(p.active.slug);
    else if (card.link?.target === "groceries" && mealToday) void navigate({ to: "/meal-plans/$slug", params: { slug: mealToday.plan.slug }, search: { view: "groceries", week: mealToday.week } });
    else if (card.link?.target === "retake") (card.kind === "workout" ? workoutQuiz : mealQuiz)();
  };
  return (
    <section aria-label="For you">
      <div
        ref={rail}
        className="dx-hero-rail"
        onScroll={(e) => {
          const el = e.currentTarget;
          const next = Math.round(el.scrollLeft / Math.max(1, el.scrollWidth / cards.length));
          if (next !== index) setIndex(next);
        }}
      >
        {cards.map((card) => (
          <div key={card.kind} className="dx-hero-slot">
            {card.kind === "workout" ? (
              card.state === "continue" && p.active && p.activePlan ? (
                <WorkoutContinue plan={p.activePlan} active={p.active} label={p.startLabel} busy={p.starting} onStart={p.onStart} />
              ) : card.state === "match" && p.matchPlan ? (
                <WorkoutMatch plan={p.matchPlan} onOpen={() => p.openPlan(p.matchPlan!.slug)} />
              ) : (
                <QuizHero body="Answer 4 quick questions and we'll match you to a workout plan." label="Take the workout quiz" onOpen={workoutQuiz} />
              )
            ) : card.state === "continue" && mealToday ? (
              <MealContinue today={mealToday} onOpen={() => void navigate({ to: "/meal-plans/$slug", params: { slug: mealToday.plan.slug }, search: { view: "day", week: mealToday.week, day: mealToday.day } })} />
            ) : card.state === "match" && mealBest ? (
              <MealMatch plan={mealBest} teen={p.meal?.teen ?? true} onOpen={() => p.openMealPlan(mealBest.slug)} />
            ) : (
              <QuizHero body="Answer 5 quick questions about how you eat and we'll match you to a meal plan." label="Take the meal quiz" onOpen={mealQuiz} />
            )}
          </div>
        ))}
      </div>
      <div className="dx-hero-foot">
        <div className="flex items-center gap-[6px]" aria-hidden>
          {cards.length > 1 && cards.map((c, i) => <span key={c.kind} className="dx-dot" data-on={i === index} />)}
        </div>
        {shown?.link && <button type="button" className="dx-all" onClick={() => follow(shown)}>{shown.link.label}</button>}
      </div>
    </section>
  );
}

function HeroPhoto({ url }: { url: string | null }) {
  const [failed, setFailed] = useState(false);
  const src = coverThumb(url, 900);
  return (
    <>
      {src && !failed ? <img src={src} alt="" className="dx-hero-photo" onError={() => setFailed(true)} /> : <span className="dx-hero-photo dx-hero-nophoto"><Dumbbell size={44} aria-hidden /></span>}
      <span className="dx-hero-fade" aria-hidden />
    </>
  );
}

function WorkoutContinue({ plan, active, label, busy, onStart }: { plan: Plan; active: MyActivePlan; label: string; busy: boolean; onStart: () => void }) {
  const day = plan.days.find((d) => d.dayNumber === active.nextDay && (!d.weekNumber || d.weekNumber === active.currentWeek));
  const week = Math.min(Math.max(1, active.currentWeek), active.weeks);
  const progress = planProgress(active);
  const moves = day?.moves.length ?? 0;
  const meta = [`${day?.minutes ?? plan.minutes} min`, moves ? `${moves} ${moves === 1 ? "move" : "moves"}` : null, gearLine(plan)].filter(Boolean).join(" · ");
  return (
    <article className="dx-hero-card dx-on-photo" aria-label={`Your plan: ${plan.name}`}>
      <HeroPhoto url={plan.coverUrl} />
      <span className="dx-glass-pill">Your plan</span>
      <div className="dx-hero-body">
        <p className="dx-caps truncate">{plan.name} · Week {week} of {active.weeks}</p>
        <h3 className="dx-hero-title line-clamp-3">Day {active.nextDay}: {day?.title ?? "Workout"}</h3>
        <p className="dx-hero-meta truncate">{meta}</p>
        <div className="mt-[14px] flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <div className="dx-bar" role="progressbar" aria-label="Plan progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)}>
              <span style={{ width: `${progress.fraction * 100}%` }} />
            </div>
            <p className="mt-[6px] truncate text-[12px] font-semibold">{progress.line}</p>
          </div>
          <button type="button" className="dx-white-pill" disabled={busy} onClick={onStart}>{label}</button>
        </div>
      </div>
    </article>
  );
}

function WorkoutMatch({ plan, onOpen }: { plan: Plan; onOpen: () => void }) {
  return (
    <button type="button" className="dx-hero-card dx-on-photo" onClick={onOpen} aria-label={`Your workout match: ${plan.name}`}>
      <HeroPhoto url={plan.coverUrl} />
      <span className="dx-glass-pill">Your workout match</span>
      <span className="dx-hero-body">
        <span className="dx-caps block truncate">{plan.weeks}-week plan</span>
        <span className="dx-hero-title line-clamp-3">{plan.name}</span>
        <span className="mt-3 flex items-end gap-3">
          <span className="flex min-w-0 flex-1 flex-wrap gap-[6px]">
            {[`${plan.daysPerWeek} days a week`, `${plan.minutes} min`, gearLine(plan)].map((c) => <span key={c} className="dx-glass-chip">{c}</span>)}
          </span>
          <span className="dx-arrow" aria-hidden><ArrowRight size={22} /></span>
        </span>
      </span>
    </button>
  );
}

function QuizHero({ body, label, onOpen }: { body: string; label: string; onOpen: () => void }) {
  return (
    <article className="dx-hero-card dx-quiz-hero">
      <span className="dx-circle dx-circle-a" aria-hidden />
      <span className="dx-circle dx-circle-b" aria-hidden />
      <span className="dx-circle dx-circle-c" aria-hidden />
      <span className="dx-glass-pill">2 min quiz</span>
      <div className="dx-hero-body">
        <h3 className="dx-hero-title line-clamp-3">Find the plan that fits you</h3>
        <p className="mt-2 text-[15px] leading-[21px]">{body}</p>
        <button type="button" className="dx-white-pill mt-4" aria-label={label} onClick={onOpen}>Take the quiz</button>
      </div>
    </article>
  );
}

function MealContinue({ today, onOpen }: { today: NonNullable<ReturnType<typeof activeMealsToday>>; onOpen: () => void }) {
  const art = mealPlanArt(today.plan);
  return (
    <button type="button" className="dx-hero-card dx-meal-hero" data-meal-tone={art.tone} onClick={onOpen} aria-label={`Your meal plan: ${today.plan.name}, today's meals`}>
      <span className="dx-hero-emoji" aria-hidden>{art.emoji}</span>
      <span className="dx-ink-pill">Your meal plan</span>
      <span className="dx-hero-body">
        <span className="dx-caps block truncate">{today.plan.name} · Week {today.week}, day {today.day}</span>
        <span className="dx-hero-title line-clamp-3">Today's meals</span>
        {today.meals.length > 0 && (
          <span className="mt-[14px] grid gap-2" style={{ gridTemplateColumns: `repeat(${today.meals.length}, minmax(0, 1fr))` }}>
            {today.meals.map((m) => (
              <span key={m.slot} className="dx-meal-box">
                <span className="dx-meal-slot">{m.title}</span>
                <span className="dx-meal-name line-clamp-3">{m.label}</span>
              </span>
            ))}
          </span>
        )}
      </span>
    </button>
  );
}

function MealMatch({ plan, teen, onOpen }: { plan: DiscoverMealPlan; teen: boolean; onOpen: () => void }) {
  const art = mealPlanArt(plan);
  return (
    <button type="button" className="dx-hero-card dx-meal-hero" data-meal-tone={art.tone} onClick={onOpen} aria-label={`Your meal plan match: ${plan.name}`}>
      <span className="dx-hero-emoji" aria-hidden>{art.emoji}</span>
      <span className="dx-ink-pill">Your meal plan match</span>
      <span className="dx-hero-body">
        <span className="dx-caps block truncate">{plan.weeks}-week meal plan</span>
        <span className="dx-hero-title line-clamp-3">{plan.name}</span>
        <span className="mt-3 flex items-end gap-3">
          <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{teen || !plan.averages ? mealDietLabel(plan) : `About ${mealCalories(plan)} cal a day`}</span>
          <span className="dx-arrow" aria-hidden><ArrowRight size={22} /></span>
        </span>
      </span>
    </button>
  );
}

/* ----------------------------- muscle tiles ------------------------------ */

/** The tiles row, or null when there is nothing to show (so the whole section is left out). */
function muscleTiles(stories: ReturnType<typeof useDailyStories>, onOpen: (key: string) => void): ReactNode {
  const { cards, covers, map, inputs, userId } = stories;
  const loading = !cards && !inputs.isError;
  const tiles = MUSCLE_TILES.flatMap((key) => {
    const card = cards?.find((c) => c.key === key);
    return card ? [card] : [];
  });
  if (!loading && (!tiles.length || !userId)) return null;
  return (
    <div className="dx-rail">
      {loading
        ? [0, 1, 2, 3].map((i) => <div key={i} className="p5-skeleton dx-tile animate-pulse" aria-hidden />)
        : tiles.map((card) => <MuscleTile key={card.key} card={card} image={map.get(covers.get(card.key) ?? "")} onOpen={() => onOpen(card.key)} />)}
    </div>
  );
}

function MuscleTile({ card, image, onOpen }: { card: DailyStoryCard; image: { imageStart: string | null; imageBg: string | null } | undefined; onOpen: () => void }) {
  const meta = dailyStoryMeta(card.daily.workout);
  return (
    <button type="button" className="dx-tile" onClick={onOpen} aria-label={`${card.daily.title}, ${meta}`}>
      <span className="dx-tile-art" style={{ background: image?.imageBg ?? DAILY_WORKOUT_COVER_FALLBACK }}>
        {image?.imageStart ? <img src={image.imageStart} alt="" loading="lazy" /> : <Dumbbell size={28} aria-hidden />}
      </span>
      <span className="block px-3 pb-3 pt-[10px]">
        <span className="dx-title block truncate text-[15px]">{card.daily.title}</span>
        <span className="dx-sub block truncate">{meta}</span>
      </span>
    </button>
  );
}

/* ------------------------------ plan rows -------------------------------- */

type PlansQuery = ReturnType<typeof usePlans>;

function TopPlans({ plans, starts, openPlan, onAll }: { plans: PlansQuery; starts: Record<string, number>; openPlan: (slug: string) => void; onAll: () => void }) {
  const rows = topPlanRows(plans.data ?? [], starts);
  if (!plans.isPending && !plans.isError && !rows.plans.length) return null;
  const title = rows.ranked ? "Top plans" : "Workout plans";
  return (
    <section aria-label={title}>
      <SectionHead title={title} onAll={onAll} />
      <div className="flex flex-col gap-[10px] px-4">
        {plans.isError ? (
          <DiscoverError kind="plans" retry={() => void plans.refetch()} />
        ) : plans.isPending ? (
          [0, 1, 2].map((i) => <div key={i} className="p5-skeleton h-[100px] animate-pulse rounded-[20px]" />)
        ) : (
          rows.plans.map((p, i) => (
            <button key={p.id} type="button" className="dx-top-row" onClick={() => openPlan(p.slug)}>
              {rows.ranked && (
                <svg className="dx-rank" width="34" height="52" viewBox="0 0 34 52" aria-label={`Number ${i + 1}`} role="img">
                  <text x="17" y="42" textAnchor="middle">{i + 1}</text>
                </svg>
              )}
              <DiscoverImage url={p.coverUrl} fallbackSize={24} className="h-[76px] w-[76px] rounded-[16px]" />
              <span className="min-w-0 flex-1">
                <span className="dx-title block truncate">{p.name}</span>
                <span className="dx-sub block truncate">{planMeta(p)}</span>
                <span className="dx-sub block truncate font-semibold">{planGearLevelLine(p)}</span>
              </span>
            </button>
          ))
        )}
      </div>
    </section>
  );
}

function PlansTab({ plans, active, matchSlug, chip, onChip, openPlan }: {
  plans: PlansQuery; active: MyActivePlan | null; matchSlug: string | null; chip: string; onChip: (key: string) => void; openPlan: (slug: string) => void;
}) {
  const all = plans.data ?? [];
  const chips = PLAN_CHIPS.filter((c) => c.key === "all" || plansForGoal(all, c, null).length > 0);
  const chosen = chips.find((c) => c.key === chip) ?? chips[0];
  const list = chosen ? plansForGoal(all, chosen, active?.slug ?? null) : all;
  return (
    <>
      <div className="dx-rail dx-chips" role="group" aria-label="Filter plans">
        {chips.map((c) => (
          <button key={c.key} type="button" className="dx-chip" aria-pressed={chosen?.key === c.key} onClick={() => onChip(c.key)}>{c.label}</button>
        ))}
      </div>
      <div className="flex flex-col gap-[10px] px-4">
        {plans.isError ? (
          <DiscoverError kind="plans" retry={() => void plans.refetch()} />
        ) : plans.isPending ? (
          [0, 1, 2, 3].map((i) => <div key={i} className="p5-skeleton h-[112px] animate-pulse rounded-[20px]" />)
        ) : !list.length ? (
          <p className="dx-note">No plans here yet. Try another filter.</p>
        ) : (
          list.map((p) => (
            <button key={p.id} type="button" className="dx-plan-row" onClick={() => openPlan(p.slug)}>
              <DiscoverImage url={p.coverUrl} fallbackSize={24} className="h-[112px] w-[112px]" />
              <span className="flex min-w-0 flex-1 flex-col justify-center px-[14px]">
                {active?.slug === p.slug ? <span className="dx-tag">Your plan</span> : matchSlug === p.slug ? <span className="dx-tag">Your match</span> : null}
                <span className="dx-title block truncate text-[17px]">{p.name}</span>
                <span className="dx-sub block truncate">{planMeta(p)}</span>
                <span className="dx-sub block truncate font-semibold">{planGearLevelLine(p)}</span>
              </span>
            </button>
          ))
        )}
      </div>
    </>
  );
}

/* ------------------------------ meal plans ------------------------------- */

type MealQuery = ReturnType<typeof useMealDiscover>;

function MealPlanTile({ plan, match, sub, onOpen }: { plan: DiscoverMealPlan; match: boolean; sub: string; onOpen: () => void }) {
  const art = mealPlanArt(plan);
  return (
    <button type="button" className="dx-meal-card" data-meal-tone={art.tone} onClick={onOpen}>
      <span className="dx-meal-emoji" aria-hidden>{art.emoji}</span>
      {match && <span className="dx-match-tag">Your match</span>}
      <span className="mt-auto block min-w-0">
        <span className="dx-title block truncate text-[15px]">{plan.name}</span>
        <span className="dx-sub dx-sub-ink block truncate">{sub}</span>
      </span>
    </button>
  );
}

function MealGridBody({ query, plans, best, sub, openMealPlan }: { query: MealQuery; plans: DiscoverMealPlan[]; best: string | null; sub: (p: DiscoverMealPlan) => string; openMealPlan: (slug: string) => void }) {
  if (query.isError) {
    return (
      <div className="p5-error p5-error-row mx-4" role="alert">
        <div className="min-w-0 flex-1"><strong>Couldn't load meal plans</strong><p>Check your connection and try again.</p></div>
        <Button variant="ghost" className="p5-outline" onClick={() => void query.refetch()}>Try again</Button>
      </div>
    );
  }
  return (
    <div className="dx-grid px-4">
      {query.isPending
        ? [0, 1, 2, 3].map((i) => <div key={i} className="p5-skeleton dx-meal-card animate-pulse" />)
        : plans.map((p) => <MealPlanTile key={p.slug} plan={p} match={best === p.slug} sub={sub(p)} onOpen={() => openMealPlan(p.slug)} />)}
    </div>
  );
}

function MealPlansGrid({ query, limit, title, onAll, openMealPlan }: { query: MealQuery; limit: number; title: string; onAll: () => void; openMealPlan: (slug: string) => void }) {
  const row = query.data ? mealDiscoverRow(query.data) : null;
  const teen = query.data?.teen ?? true;
  if (row && !row.plans.length) return null;
  return (
    <section aria-label={title}>
      <SectionHead title={title} onAll={onAll} />
      <MealGridBody query={query} plans={(row?.plans ?? []).slice(0, limit)} best={row?.best ?? null} openMealPlan={openMealPlan}
        sub={(p) => (teen || !p.averages ? mealDietLabel(p) : `${mealCalories(p)} cal a day`)} />
    </section>
  );
}

function MealsTab({ query, goal, onGoal, openMealPlan }: { query: MealQuery; goal: string; onGoal: (key: string) => void; openMealPlan: (slug: string) => void }) {
  const navigate = useNavigate();
  const row = query.data ? mealDiscoverRow(query.data) : null;
  const teen = query.data?.teen ?? true;
  const chips = mealGoalChips(row?.plans ?? []);
  const chosen = chips.some((c) => c.key === goal) ? goal : "all";
  const list = (row?.plans ?? []).filter((p) => chosen === "all" || p.goals.includes(chosen));
  const quizTaken = !!(query.data && mealDiscoverMatches(query.data));
  return (
    <section aria-label="Meal plans">
      {chips.length > 0 && (
        <div className="dx-rail dx-chips" role="group" aria-label="Filter meal plans by goal">
          {[{ key: "all", label: "All" }, ...chips].map((c) => (
            <button key={c.key} type="button" className="dx-chip" aria-pressed={chosen === c.key} onClick={() => onGoal(c.key)}>{c.label}</button>
          ))}
        </div>
      )}
      <MealGridBody query={query} plans={list} best={row?.best ?? null} openMealPlan={openMealPlan}
        sub={(p) => (teen || !p.averages ? mealDietLabel(p) : `${mealCalories(p)} cal · ${p.averages.protein}g protein`)} />
      {query.data && (
        <p className="dx-note mt-4">
          {quizTaken ? "Not quite right? " : "Not sure which one? "}
          <button type="button" className="dx-inline-link" onClick={() => void navigate({ to: "/find-meal-plan", search: { step: 1 } })}>
            {quizTaken ? "Retake meal quiz" : "Take the meal quiz"}
          </button>
        </p>
      )}
    </section>
  );
}

/* ------------------------------ community -------------------------------- */

function CommunityCard({ card, onOpen }: { card: DiscoverCard; onOpen: () => void }) {
  return (
    <button type="button" className="dx-plan-row dx-community" onClick={onOpen}>
      {!card.coverUrl && card.drawing ? (
        <span className="p5-image h-24 w-24" style={{ background: card.drawing.bg }}><img src={card.drawing.src} alt="" loading="lazy" /></span>
      ) : (
        <DiscoverImage url={card.coverUrl} fallbackSize={24} className="h-24 w-24" />
      )}
      <span className="flex min-w-0 flex-1 flex-col justify-center px-[14px]">
        <span className="dx-title block truncate">{card.name}</span>
        <span className="dx-sub block truncate">{card.exercises} {card.exercises === 1 ? "move" : "moves"} · {card.minutes} min</span>
        <span className="dx-sub block truncate">by {card.author}</span>
      </span>
    </button>
  );
}

function useWorkoutMatch(saved: SavedQuiz | null, plans: Plan[]) {
  const { data } = useQuery({ queryKey: ["my-groups"], queryFn: () => listMyGroups(), staleTime: 60_000, enabled: !!saved });
  const targets = (data?.groups ?? []).map((g) => weeklyTarget({ frequency: g.frequency, days_per_week: g.daysPerWeek }));
  const crewDays = targets.length ? Math.max(...targets) : null;
  return useMemo(() => (saved && plans.length ? matchPlans(plans, saved.answers, crewDays) : null), [plans, saved, crewDays]);
}
