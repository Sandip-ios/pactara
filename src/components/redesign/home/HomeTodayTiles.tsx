import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";
import { dailyCounts } from "@/lib/daily-workout";
import { mealTile, planWorkoutTile, splitWorkoutTile, tilesLayout, type MealTileData, type WorkoutTile, type WorkoutTileAction } from "@/lib/home-tiles";
import { setMealEaten } from "@/lib/meal-plans/meal-plan-page.functions";
import { dailyWorkoutQuery, mealTileQuery } from "@/lib/new-home-queries";
import { nextSplitWorkout } from "@/lib/training-split";
import { HOME_WEEK_LINK } from "@/lib/week-plan";
import type { DailyStoryCard } from "@/lib/daily-workout";
import { setTodayResumeVisible } from "@/lib/today-resume";
import { useMatchActions } from "../match/MatchDeck";
import { newToast } from "../new-toast";
import { DailyWorkoutViewer } from "./DailyWorkoutViewer";
import { EntryTileView, MealTileView, TilesRow, TilesSkeleton, WorkoutTileView } from "./TodayTileViews";
import { useDailyStories } from "./useDailyStories";
import { useSplitCard } from "./useSplitCard";
import type { useTodayPlan } from "./useTodayPlan";

export const TODAY_TILES_ANCHOR = "today-tiles";
const COUNT_KEY = "home-tiles-count";
const lastCount = (): 1 | 2 => {
  try { return localStorage.getItem(COUNT_KEY) === "1" ? 1 : 2; } catch { return 2; }
};

type Stories = ReturnType<typeof useDailyStories>;

/** Home's Today tiles: today's workout (an active plan wins over a split) and the next meal, or the one entry tile. */
export function HomeTodayTiles({ todayPlan, checkedIn }: { todayPlan: ReturnType<typeof useTodayPlan>; checkedIn: boolean }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const stories = useDailyStories();
  const meals = useMealPlansFlag();
  const today = stories.today;
  const mealKey = mealTileQuery(today).queryKey;
  const mealQ = useQuery({ ...mealTileQuery(today), enabled: meals.enabled });
  const saveEaten = useServerFn(setMealEaten);
  const [ticking, setTicking] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);

  // A workout finished or a check-in posted elsewhere shows here as soon as Home opens again.
  // (An answer that is on its way or seconds old, as at launch, is already that fresh.)
  useEffect(() => {
    const state = qc.getQueryState(dailyWorkoutQuery(today).queryKey);
    if (state && (state.fetchStatus === "fetching" || Date.now() - state.dataUpdatedAt < 15_000)) return;
    void qc.invalidateQueries({ queryKey: ["daily-workout"] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qc]);

  const plan = todayPlan.plan && todayPlan.plan.slug ? todayPlan.plan : null;
  const split = plan ? null : stories.inputs.data?.split ?? null;
  const todayCard = stories.cards?.find((c) => c.isToday) ?? null;
  const live = todayPlan.activeWorkout ? { elapsedMinutes: Math.max(0, Math.floor((Date.now() - todayPlan.activeWorkout.startedAt) / 60000)) } : null;

  let workout: WorkoutTile | null = null;
  if (plan) workout = planWorkoutTile(plan);
  else if (split) {
    workout = splitWorkoutTile({
      split, today, checkedIn, live,
      moves: todayCard ? dailyCounts(todayCard.daily.workout).exercises : null,
      minutes: todayCard?.daily.workout.minutes ?? stories.inputs.data?.setup?.minutes ?? null,
      doneMinutes: stories.inputs.data?.doneMinutes ?? null,
    });
    // A day they swapped to another body part shows what they'll actually train.
    if (workout && workout.state !== "rest" && stories.inputs.data?.override && todayCard) workout = { ...workout, title: todayCard.daily.title, lines: workout.lines.filter((l) => !l.startsWith("With ")) };
  }
  const mealData = meals.enabled && mealQ.isSuccess ? mealQ.data : null;
  const meal = mealData ? mealTile(mealData) : null;

  const loading = todayPlan.loading || (!plan && stories.inputs.isPending) || !meals.ready || (meals.enabled && mealQ.isPending);
  const layout = tilesLayout({ workout: !!workout, meal: !!meal });
  useEffect(() => {
    if (loading) return;
    try { localStorage.setItem(COUNT_KEY, String(layout.tiles.length)); } catch { /* storage unavailable */ }
  }, [loading, layout.tiles.length]);

  // The floating workout bar steps aside while the tile's Resume is on screen.
  const resumeShown = !loading && workout?.state === "in-progress";
  useEffect(() => {
    const el = rowRef.current;
    if (!resumeShown || !el) { setTodayResumeVisible(false); return; }
    const io = new IntersectionObserver(([e]) => setTodayResumeVisible(!!e?.isIntersecting));
    io.observe(el);
    return () => { io.disconnect(); setTodayResumeVisible(false); };
  }, [resumeShown]);

  // A tap on the 7 AM push opens Home here.
  const scrolled = useRef(false);
  useEffect(() => {
    if (scrolled.current || loading) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("today") !== "workout") return;
    scrolled.current = true;
    rowRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    q.delete("today");
    const rest = q.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
  }, [loading]);

  if (loading) return <TilesSkeleton count={lastCount()} />;

  const setEaten = (data: MealTileData, slot: MealTileData["eaten"][number], eaten: boolean) => {
    qc.setQueryData<MealTileData | null>(mealKey, (d) => (d ? { ...d, eaten: eaten ? [...d.eaten.filter((s) => s !== slot), slot] : d.eaten.filter((s) => s !== slot) } : d));
    return saveEaten({ data: { slug: data.slug, eatenOn: today, slot, eaten } }).finally(() => {
      void qc.invalidateQueries({ queryKey: ["today-meal"] });
      void qc.invalidateQueries({ queryKey: ["meal-plan-eaten", data.slug] });
    });
  };
  const ateIt = () => {
    const slot = meal?.meal?.slot;
    if (!mealData || !slot || ticking) return;
    setTicking(true);
    setEaten(mealData, slot, true)
      .then(() => newToast("Marked as eaten", {
        undo: () => { void setEaten(mealData, slot, false).catch(() => { void qc.invalidateQueries({ queryKey: mealKey }); newToast("Couldn't undo that. Try again."); }); },
      }))
      .catch(() => { void qc.invalidateQueries({ queryKey: mealKey }); newToast("Couldn't save that. Try again."); })
      .finally(() => setTicking(false));
  };
  const openDay = () => { if (mealData) void navigate({ to: "/meal-plans/$slug", params: { slug: mealData.slug }, search: { view: "day", week: mealData.week, day: mealData.day } }); };
  const mealAction = (action: "recipe" | "ate" | "meals") => {
    if (!mealData) return;
    if (action === "ate") return ateIt();
    const m = meal?.meal;
    if (action === "recipe" && m?.recipeSlug) return void navigate({ to: "/meal-plans/$slug", params: { slug: mealData.slug }, search: { view: "recipe", recipe: m.recipeSlug, week: mealData.week, day: mealData.day, slot: m.slot } });
    openDay();
  };

  const planAction = (action: WorkoutTileAction) => {
    if (!plan) return;
    if (action === "start") return void todayPlan.startPlan();
    if (action === "resume") return void navigate({ to: "/workout/log" });
    void navigate({ to: "/plans/$slug", params: { slug: plan.slug } });
  };

  return (
    <div ref={rowRef} id={TODAY_TILES_ANCHOR} className="scroll-mt-4">
      {workout || meal ? <TodayWeekLink /> : null}
      <TilesRow layout={layout}>
        {layout.tiles.map((kind) => {
          if (kind === "entry") return <EntryTileView key="entry" onGo={() => void navigate({ to: "/plan-setup" })} />;
          if (kind === "meal") return meal ? <MealTileView key="meal" tile={meal} busy={ticking} onAction={mealAction} onTap={openDay} /> : null;
          if (!workout) return null;
          return plan
            ? <WorkoutTileView key="workout" tile={workout} onAction={planAction} onTap={() => planAction("view")} />
            : <SplitTile key="workout" tile={workout} stories={stories} />;
        })}
      </TilesRow>
    </div>
  );
}

/** "Today" with the link to the week, above the tiles of anyone who has a split, a plan or a meal plan. */
export function TodayWeekLink({ onOpen }: { onOpen?: () => void }) {
  const cls = "flex min-h-11 items-center gap-0.5 text-[15px] font-bold text-[#6D28D9]";
  return (
    <div className="mx-4 mt-3 flex items-center justify-between">
      <h2 className="text-[19px] font-extrabold tracking-[-0.01em]">{HOME_WEEK_LINK.title}</h2>
      {onOpen
        ? <button type="button" className={cls} onClick={onOpen}>{HOME_WEEK_LINK.link}<ChevronRight size={18} aria-hidden /></button>
        : <Link to="/my-week" className={cls}>{HOME_WEEK_LINK.link}<ChevronRight size={18} aria-hidden /></Link>}
    </div>
  );
}

/** The split member's tile: Start logs today's workout like the daily workout does; a tap opens the workout viewer. */
function SplitTile({ tile, stories }: { tile: WorkoutTile; stories: Stories }) {
  const navigate = useNavigate();
  const today = stories.cards?.find((c) => c.isToday) ?? null;
  const split = stories.inputs.data?.split ?? null;
  const cardFor = useSplitCard(stories);
  // A rest day shows the workout that comes next; started from here it counts today.
  const next = tile.state === "rest" && split ? nextSplitWorkout(split, stories.today) : null;
  const nextCard: DailyStoryCard | null = next ? cardFor(next.date, next.day) : null;
  const card = tile.state === "rest" ? nextCard : today;
  const due = split && !stories.inputs.data?.override ? (next ? next.day.part : tile.state === "start" ? tile.title : null) : null;
  const actions = useMatchActions(stories.userId ?? "", { day: stories.today, focus: card?.focus ?? [] });
  const [openKey, setOpenKey] = useState<string | null>(null);
  // The library couldn't build the workout: the week and the Start a workout screen still work.
  const view = () => { if (card) setOpenKey(card.key); else void navigate({ to: "/my-week" }); };
  const onAction = (action: WorkoutTileAction) => {
    if (action === "week") return void navigate({ to: "/my-week" });
    if (action === "resume") return void navigate({ to: "/workout/log" });
    if (action === "view") return view();
    if (card && stories.userId) actions.start(card.daily.workout, { splitPart: due });
    else void navigate({ to: "/workout" });
  };
  const waiting = tile.button.action === "start" && !stories.ready && !stories.inputs.isError;
  return (
    <>
      <WorkoutTileView tile={tile} busy={actions.busy || waiting} onAction={onAction} onTap={() => (tile.tap === "week" ? void navigate({ to: "/my-week" }) : view())} />
      {stories.cards && stories.userId && openKey !== null && (
        <DailyWorkoutViewer cards={nextCard ? [nextCard] : stories.cards} openKey={openKey} userId={stories.userId} today={stories.today} onOpenKey={setOpenKey} onClose={() => setOpenKey(null)} onPickToday={nextCard ? () => undefined : stories.pickToday} splitPart={due} />
      )}
    </>
  );
}
