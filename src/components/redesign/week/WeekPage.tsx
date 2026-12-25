import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { dailyMoves, type DailyStoryCard } from "@/lib/daily-workout";
import { getMyWeek } from "@/lib/my-week.functions";
import { localToday } from "@/lib/plan-setup-flow";
import { defaultOpenDay, doseText, weekNav, weekRangeLabel, weekStartOf, type WeekMeal } from "@/lib/week-plan";
import { weekDayViews, weekHeader, type BuiltWorkout, type WeekDayView, type WeekItem } from "@/lib/week-view";
import { useMatchActions } from "../match/MatchDeck";
import { DailyWorkoutViewer } from "../home/DailyWorkoutViewer";
import { useDailyStories } from "../home/useDailyStories";
import { useSplitCard } from "../home/useSplitCard";
import { useTodayPlan } from "../home/useTodayPlan";
import { ChangePlan } from "./ChangePlan";
import { WeekScreen, type WeekHandlers } from "./WeekViews";

/** Where they were when they opened a recipe or an exercise, so coming back lands on the same open day and scroll position. */
let memory: { today: string; week: string; open: string | null; top: number } | null = null;

/** Your week: Monday to Sunday of the member's workouts and meals, one day open at a time. */
export function WeekPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const qc = useQueryClient();
  const [today] = useState(() => localToday());
  const [back] = useState(() => { const m = memory && memory.today === today ? memory : null; memory = null; return m; });
  const [week, setWeek] = useState(() => back?.week ?? weekStartOf(today));
  const [open, setOpen] = useState<string | null>(() => (back ? back.open : today));
  const [changing, setChanging] = useState(false);
  const [viewer, setViewer] = useState<{ card: DailyStoryCard; splitPart: string | null } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const fetchWeek = useServerFn(getMyWeek);
  const q = useQuery({ queryKey: ["my-week", today, week], queryFn: () => fetchWeek({ data: { today, week } }), staleTime: 0, placeholderData: keepPreviousData });
  const data = q.data && q.data.weekStart === week ? q.data : null;
  const limits = q.data?.limits ?? null;
  // A week outside what can be shown lands on the nearest one.
  useEffect(() => { if (q.data && !q.isPlaceholderData && q.data.weekStart !== week) setWeek(q.data.weekStart); }, [q.data, q.isPlaceholderData, week]);

  const stories = useDailyStories();
  const todayPlan = useTodayPlan();
  const cardFor = useSplitCard(stories);
  const actions = useMatchActions(stories.userId ?? "", { day: today, focus: [] });
  const running = !!todayPlan.activeWorkout;
  const map = stories.map;

  const cards = useMemo(() => new Map<string, DailyStoryCard | null>(), [cardFor]);
  const cardOf = (date: string, item: WeekItem) => {
    if (item.kind !== "split") return null;
    const key = `${date}:${item.part}`;
    if (!cards.has(key)) cards.set(key, cardFor(date, item));
    return cards.get(key) ?? null;
  };
  const views = useMemo(() => {
    if (!data) return null;
    const build = (date: string, item: WeekItem): BuiltWorkout | null => {
      const art = (id: string | null) => { const e = id ? map.get(id) : undefined; return { image: e?.imageStart ?? null, bg: e?.imageBg ?? null }; };
      if (item.kind === "plan") return { minutes: item.minutes, exercises: item.moves.map((m) => ({ id: m.exerciseId, name: m.name, dose: m.dose, ...art(m.exerciseId) })) };
      const card = cardOf(date, item);
      if (!card) return null;
      return { minutes: card.daily.workout.minutes, exercises: dailyMoves(card.daily.workout).map((m) => ({ id: m.exerciseId, name: m.name, dose: doseText(m.dose), ...art(m.exerciseId) })) };
    };
    return weekDayViews(data, { running, build });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, running, cards, map]);

  // Coming back from a recipe or an exercise: the same scroll position. The page keeps growing after the
  // first draw (the exercises arrive, the open day settles), so the position is put back until it holds,
  // and never once they touch the page.
  const hasViews = !!views;
  useEffect(() => {
    const el = scroller.current;
    if (!back || !hasViews || !el) return;
    let live = true;
    const stop = () => { live = false; ro?.disconnect(); window.clearTimeout(timer); for (const e of EVENTS) el.removeEventListener(e, stop); };
    const apply = () => { if (!live) return; el.scrollTop = back.top; if (Math.abs(el.scrollTop - back.top) < 2) stop(); };
    const EVENTS = ["pointerdown", "wheel", "touchstart", "keydown"] as const;
    for (const e of EVENTS) el.addEventListener(e, stop, { passive: true });
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(apply);
    if (ro) for (const child of Array.from(el.children)) ro.observe(child);
    const timer = window.setTimeout(stop, 3000);
    apply();
    return stop;
  }, [back, hasViews]);

  const empty = !!q.data && !q.isPlaceholderData && !q.data.workouts && !q.data.hasMeals;
  // Nothing set up: the setup is where a week comes from.
  useEffect(() => { if (empty) void navigate({ to: "/plan-setup", replace: true }); }, [empty, navigate]);

  const goBack = () => { if (window.history.length > 1) router.history.back(); else void navigate({ to: "/home", replace: true }); };
  const remember = () => { memory = { today, week, open, top: scroller.current?.scrollTop ?? 0 }; };
  const changeWeek = (w: string) => { setWeek(w); setOpen(defaultOpenDay(w, today)); scroller.current?.scrollTo({ top: 0 }); };
  /** The split's next workout counts when it is started here, on a rest day too. */
  const countsToday = (date: string) => !!data && !data.trainedToday && data.next?.date === date;

  const startItem = (date: string, item: WeekItem | null) => {
    if (running) return void navigate({ to: "/workout/log" });
    if (!item) return;
    if (item.kind === "plan") return void todayPlan.startPlan();
    const card = cardOf(date, item);
    if (card && stories.userId) actions.start(card.daily.workout, { splitPart: item.part });
    else void navigate({ to: "/workout" });
  };
  const handlers: WeekHandlers = {
    onStart: (day) => startItem(day.date, day.item),
    onResume: () => void navigate({ to: "/workout/log" }),
    onView: (day) => {
      const item = day.item;
      if (!item) return;
      if (item.kind === "plan") {
        if (!q.data?.plan) return;
        remember();
        return void navigate({ to: "/plans/$slug/day", params: { slug: q.data.plan.slug }, search: { week: item.week, day: item.day } });
      }
      const card = cardOf(day.date, item);
      if (card) setViewer({ card, splitPart: countsToday(day.date) ? item.part : null });
    },
    onExercise: (_day, e) => { if (!e.id) return; remember(); void navigate({ to: "/exercises/$exerciseId/how-to", params: { exerciseId: e.id } }); },
    onMeal: (day: WeekDayView, meal: WeekMeal) => {
      const slug = q.data?.mealPlan?.slug;
      if (!slug || !day.mealRef) return;
      remember();
      if (meal.recipeSlug && meal.slot) void navigate({ to: "/meal-plans/$slug", params: { slug }, search: { view: "recipe", recipe: meal.recipeSlug, week: day.mealRef.week, day: day.mealRef.day, slot: meal.slot } });
      else void navigate({ to: "/meal-plans/$slug", params: { slug }, search: { view: "day", week: day.mealRef.week, day: day.mealRef.day } });
    },
    onTrain: (day) => { if (day.trainItem) startItem(day.trainItem.date, day.trainItem.item); },
  };

  const nav = limits ? weekNav(week, limits) : { prev: null, next: null };
  const header = data ? weekHeader(data) : { range: weekRangeLabel(week), count: null, segments: [] };
  const waiting = !!views && !!data && data.workouts === "split" && !stories.ready && !stories.inputs.isError;
  return (
    <>
      <WeekScreen
        scrollRef={scroller}
        header={header}
        days={empty ? null : views}
        open={open}
        error={q.isError && !data}
        busy={actions.busy || waiting}
        prev={nav.prev}
        next={nav.next}
        onOpen={setOpen}
        onBack={goBack}
        onChangePlan={() => setChanging(true)}
        onWeek={changeWeek}
        onRetry={() => void q.refetch()}
        handlers={handlers}
      />
      {viewer && stories.userId ? (
        <DailyWorkoutViewer cards={[viewer.card]} openKey={viewer.card.key} userId={stories.userId} today={today} onOpenKey={() => undefined} onClose={() => setViewer(null)} onPickToday={() => undefined} splitPart={viewer.splitPart} />
      ) : null}
      {q.data && !empty ? (
        <ChangePlan
          open={changing}
          onOpenChange={setChanging}
          week={q.data}
          today={today}
          onChanged={() => { void qc.invalidateQueries(); }}
          onGone={() => void navigate({ to: "/home", replace: true })}
        />
      ) : null}
    </>
  );
}
