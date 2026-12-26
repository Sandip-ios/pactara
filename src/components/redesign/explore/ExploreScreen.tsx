import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Search, X } from "lucide-react";
import { PullToRefresh } from "@/components/PullToRefresh";
import { usePlans } from "@/components/plans/PlanBits";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";
import { getDiscoverWorkouts } from "@/lib/discover-workouts.functions";
import type { DiscoverCard } from "@/lib/discover-workouts";
import { quizSearchFor } from "@/lib/plan-quiz-saved";
import {
  EXERCISE_LIBRARY_KEY,
  useExerciseLibrary,
  type LibraryExercise,
} from "@/lib/exercise-library";
import { getExploreMeals } from "@/lib/explore/explore.functions";
import type { ExploreMeals } from "@/lib/explore/explore.server";
import { unpackMeals } from "@/lib/explore/explore-meals";
import {
  EXPLORE_RECHECK,
  exploreMealsKey,
  explorePlanPhotosKey,
} from "@/lib/explore/explore-cache";
import { explorePhotoUrl } from "@/lib/explore/explore-photos";
import { planPhotoUrl, WORKOUT_QUIZ_PHOTO } from "@/lib/explore/explore-plans";
import { toWallExercise } from "@/lib/explore/explore-exercises";
import {
  exploreMemory,
  exploreMemoryFor,
  setExplorePicks,
  useExplorePicks,
  wallSeed,
} from "@/lib/explore/explore-state";
import {
  buildWall,
  CHIPS,
  chipsFor,
  FIRST_TILES,
  MORE_TILES,
  mosaicCells,
  shownCount,
  TAB_LABEL,
  tabFromLink,
  tabsFor,
  toggleChip,
  toWallWorkout,
  type ExploreTab,
  type WallExercise,
  type WallWorkout,
} from "@/lib/explore/explore-wall";
import { localDay } from "@/lib/local-day";
import { refetchKeys } from "@/lib/pull-to-refresh";
import { togglePick } from "@/lib/search-selection";
import { AddPicksSheet, PickTray } from "../DiscoverExercises";
import { DiscoverSearch } from "../DiscoverSearch";
import { DiscoverWorkoutSheet } from "../DiscoverWorkoutSheet";
import { ExploreTile } from "./ExploreTile";
import { MoreLikeThis } from "./MoreLikeThis";
import { useExploreDaily } from "./use-explore-daily";
import { useExplorePlans } from "./use-explore-plans";
import { useExploreUserId } from "./use-explore-user";
import "../discover-page.css";
import "./explore.css";

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const SKELETON = mosaicCells(24);

/** What search can refresh along with the wall. */
const REFRESH_KEYS = [
  ["plans"],
  ["my-plans"],
  ["plan-quiz"],
  ["meal-discover"],
  ["plan-answers"],
  ["discover-workouts"],
];

/**
 * Discover (new version): the photo wall of meals, exercises, plans and members' workouts.
 * In the address, `like` opens More like this and `search` opens search, each its own step back.
 */
export function ExploreScreen({
  like,
  searching,
  urlTab,
}: {
  like: string | undefined;
  searching: boolean;
  /** A link from before the wall (?tab=plans). */
  urlTab: string | undefined;
}) {
  const flag = useMealPlansFlag();
  const mealsOn = flag.ready && flag.enabled;
  const navigate = useNavigate({ from: "/groups/" });
  const router = useRouter();
  const queryClient = useQueryClient();
  const userId = useExploreUserId();
  const loadMeals = useServerFn(getExploreMeals);
  const mealsQuery = useQuery({
    queryKey: exploreMealsKey(userId),
    queryFn: async (): Promise<ExploreMeals> => {
      const result = await loadMeals();
      return result.ok
        ? { ok: true, teen: result.teen, meals: unpackMeals(result.packed) }
        : { ok: false };
    },
    enabled: mealsOn && !!userId,
    ...EXPLORE_RECHECK,
    retry: 1,
    networkMode: "always",
  });
  // Plans and members' workouts load next to the meals and never hold up the first tiles.
  const plans = useExplorePlans(userId, { on: mealsOn, ready: flag.ready });
  const catalog = usePlans();
  const loadWorkouts = useServerFn(getDiscoverWorkouts);
  const community = useInfiniteQuery({
    queryKey: ["discover-workouts", "community", "wall"],
    queryFn: ({ pageParam }) =>
      loadWorkouts({ data: { muscle: "all", q: "", offset: pageParam, community: true } }),
    initialPageParam: 0,
    getNextPageParam: (last) => last.nextOffset ?? undefined,
    staleTime: 30_000,
    retry: 1,
  });
  const workouts = useMemo(
    () =>
      (community.data?.pages ?? [])
        .flatMap((page) => page.items)
        .map(toWallWorkout)
        .filter((w): w is WallWorkout => !!w),
    [community.data],
  );
  const library = useExerciseLibrary();

  const [tab, setTabState] = useState<ExploreTab>(() => {
    // An old link (?tab=plans) opens its tab; without one the wall is as it was left.
    const linked = tabFromLink(urlTab);
    if (linked && linked !== exploreMemory.tab)
      Object.assign(exploreMemory, { tab: linked, chips: [], scrollTop: 0, wanted: 0 });
    return exploreMemory.tab;
  });
  const [chips, setChipsState] = useState<string[]>(exploreMemory.chips);
  const [wanted, setWanted] = useState(exploreMemory.wanted || FIRST_TILES);
  const [hero, setHero] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [query, setQueryState] = useState(searching ? exploreMemory.query : "");
  const [sheet, setSheet] = useState<DiscoverCard | null>(null);
  const setQuery = (next: string) => {
    exploreMemory.query = next;
    setQueryState(next);
  };
  // The words stay while search is open (also behind More like this and on the way back); closing it clears them.
  useEffect(() => {
    if (searching) return;
    exploreMemory.query = "";
    setQueryState("");
  }, [searching]);
  // Another account in the same session starts with a clean wall, not the last member's tab, chips and picks.
  useEffect(() => {
    if (!userId || !exploreMemoryFor(userId)) return;
    setTabState("explore");
    setChipsState([]);
    setWanted(FIRST_TILES);
  }, [userId]);
  const picked = useExplorePicks();
  const scroll = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const [short, setShort] = useState(false);
  useEffect(() => {
    const check = () => setShort(window.innerHeight < 700);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Meals may only show from a list the server filtered for this member. No list (still loading, switched off, or their answers could not be read): no meals.
  const mealsOk = mealsOn && mealsQuery.data?.ok === true;
  const meals = mealsOk && mealsQuery.data?.ok ? mealsQuery.data.meals : null;
  const teen = mealsQuery.data?.ok ? mealsQuery.data.teen : true;
  const mealsFailed = mealsOn && (mealsQuery.isError || mealsQuery.data?.ok === false);
  const mealsLoading = !flag.ready || (mealsOn && mealsQuery.isPending);
  const tabs = tabsFor({ meals: mealsOn, teen });
  const shownTab: ExploreTab = tabs.includes(tab) ? tab : "explore";
  // Today's workouts by muscle are only built for the Exercises tab, a link to one, or a search.
  const daily = useExploreDaily(
    userId,
    library.data,
    shownTab === "exercises" || !!like?.startsWith("d.") || (searching && !!query.trim()),
  );
  const viewer = useMemo(
    () => ({
      meals: mealsOn,
      teen,
      plans: plans.all.filter((p) => !p.mine),
      workouts,
      daily: daily.done ? (daily.wall ?? []) : null,
    }),
    [mealsOn, teen, plans.all, workouts, daily.done, daily.wall],
  );

  const exercises = useMemo(
    () => (library.data ?? []).map(toWallExercise).filter((e): e is WallExercise => !!e),
    [library.data],
  );
  const byId = useMemo(() => new Map((library.data ?? []).map((e) => [e.id, e])), [library.data]);
  const seed = userId ? wallSeed(userId, localDay()) : null;
  const ready =
    !!seed &&
    (shownTab === "plans"
      ? !plans.loading
      : !mealsLoading && (!library.isPending || shownTab === "meals"));
  const activeChips = useMemo(
    () => chips.filter((id) => chipsFor(shownTab, [], viewer).some((c) => c.id === id)),
    [chips, shownTab, viewer],
  );
  // With only today's workouts asked for, there is nothing to show until they are built.
  const dailyWait = shownTab === "exercises" && activeChips.includes("today") && !daily.done;
  // The tiles on the screen keep their places when plans or more workouts arrive, and on the way back.
  const builtFor = `${shownTab}|${activeChips.join(",")}|${seed}`;
  const items = useMemo(
    () =>
      ready && seed && !dailyWait
        ? buildWall({
            tab: shownTab,
            chips: activeChips,
            meals,
            exercises,
            plans: plans.all,
            workouts,
            daily: daily.wall ?? [],
            pending: {
              plans: plans.loading,
              workouts: community.isPending,
              daily: shownTab === "exercises" && !daily.done,
            },
            seed,
            keep: exploreMemory.frozen.for === builtFor ? exploreMemory.frozen.keys : [],
          })
        : [],
    [
      ready,
      seed,
      shownTab,
      activeChips,
      meals,
      exercises,
      plans.all,
      plans.loading,
      workouts,
      community.isPending,
      daily.wall,
      daily.done,
      dailyWait,
      builtFor,
    ],
  );
  const shown = shownCount(wanted, items.length);
  useEffect(() => {
    if (ready && !dailyWait)
      exploreMemory.frozen = { for: builtFor, keys: items.slice(0, shown).map((x) => x.key) };
  }, [ready, dailyWait, builtFor, items, shown]);
  // More members' workouts, a page at a time, once the wall has used nearly all it has.
  const workoutsShown = useMemo(
    () => items.slice(0, shown).filter((x) => x.kind === "workout").length,
    [items, shown],
  );
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = community;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && workoutsShown >= workouts.length - 2)
      void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, workoutsShown, workouts.length]);
  const cells = useMemo(
    () => mosaicCells(shown === items.length ? items.length : shown),
    [shown, items.length],
  );
  const timeFilter = activeChips.some((id) => CHIPS[id]?.group === "time");

  const toTop = () =>
    scroll.current?.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
  const setTab = (next: ExploreTab) => {
    exploreMemory.tab = next;
    exploreMemory.chips = [];
    exploreMemory.scrollTop = 0;
    exploreMemory.wanted = 0;
    setTabState(next);
    setChipsState([]);
    setWanted(FIRST_TILES);
    scroll.current?.scrollTo({ top: 0 });
  };
  const setChips = (next: string[]) => {
    exploreMemory.chips = next;
    exploreMemory.scrollTop = 0;
    exploreMemory.wanted = 0;
    setChipsState(next);
    setWanted(FIRST_TILES);
    scroll.current?.scrollTo({ top: 0 });
  };

  // Coming back (from More like this, a recipe, an exercise): the same place on the wall, once its tiles are there.
  // The router also moves scroll containers when the address changes, so for a moment the wall's own
  // remembered place wins, unless the member is already scrolling.
  const hold = useRef(0);
  const likeOpen = useRef(!!like);
  likeOpen.current = !!like;
  const hasTiles = items.length > 0;
  useLayoutEffect(() => {
    const el = scroll.current;
    if (like || !hasTiles || !el) return;
    const want = exploreMemory.scrollTop;
    if (!want) return;
    hold.current = performance.now() + 300;
    let frame = 0;
    const keep = () => {
      if (performance.now() >= hold.current) return;
      if (Math.abs(el.scrollTop - want) > 1) el.scrollTop = want;
      frame = requestAnimationFrame(keep);
    };
    keep();
    return () => cancelAnimationFrame(frame);
  }, [like, hasTiles]);
  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const onScroll = () => {
      if (!likeOpen.current && performance.now() >= hold.current)
        exploreMemory.scrollTop = el.scrollTop;
    };
    const release = () => {
      hold.current = 0;
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    el.addEventListener("touchstart", release, { passive: true });
    el.addEventListener("wheel", release, { passive: true });
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("touchstart", release);
      el.removeEventListener("wheel", release);
    };
  }, []);
  // An old link that arrives while the wall is open (?tab=plans) switches the tab, then leaves the address.
  useEffect(() => {
    const linked = tabFromLink(urlTab);
    if (!linked) return;
    if (linked !== exploreMemory.tab) setTab(linked);
    void navigate({
      search: (prev) => ({ ...prev, tab: undefined }),
      replace: true,
      resetScroll: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab]);
  useEffect(() => {
    exploreMemory.wanted = wanted;
  }, [wanted]);

  // More tiles as the end comes near, without a button.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || shown >= items.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setWanted((w) => w + MORE_TILES);
      },
      { root: scroll.current, rootMargin: "0px 0px 120% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [shown, items.length]);

  // The pick tray's height, so neither the wall's last row nor the swiper's buttons sit under it.
  useEffect(() => {
    const root = document.documentElement.style;
    const tray = picked.length ? document.querySelector<HTMLElement>(".p7-tray") : null;
    if (!tray) {
      root.removeProperty("--xw-tray");
      return;
    }
    const set = () => root.setProperty("--xw-tray", `${tray.offsetHeight}px`);
    set();
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(set);
    ro?.observe(tray);
    return () => {
      ro?.disconnect();
      root.removeProperty("--xw-tray");
    };
  }, [picked.length, short, like]);

  const open = useCallback(
    (key: string) => {
      const animate = !reducedMotion() && typeof document.startViewTransition === "function";
      if (animate) flushSync(() => setHero(key));
      // The wall stays where it is underneath: sent to the top, the picture could not grow from its tile,
      // and the place to come back to would be lost.
      likeOpen.current = true;
      void navigate({
        search: (prev) => ({ ...prev, like: key }),
        resetScroll: false,
        ...(animate ? { viewTransition: true } : {}),
      });
    },
    [navigate],
  );

  const openSearch = () =>
    void navigate({ search: (prev) => ({ ...prev, search: 1 }), resetScroll: false });
  // Cancel is a step back, like the iPhone swipe: to the wall, or to the screen that opened search.
  const closeSearch = () => {
    if (router.history.canGoBack()) router.history.back();
    else
      void navigate({
        search: (prev) => ({ ...prev, search: undefined }),
        replace: true,
        resetScroll: false,
      });
  };
  const openQuiz = (kind: "workout" | "meal") =>
    void navigate(
      kind === "meal"
        ? { to: "/find-meal-plan", search: { step: 1 } }
        : plans.savedQuiz
          ? { to: "/find-plan", search: quizSearchFor(plans.savedQuiz.answers, 1) }
          : { to: "/find-plan" },
    );

  const picks = picked.map((id) => byId.get(id)).filter((e): e is LibraryExercise => !!e);
  const togglePicked = (id: string) => setExplorePicks(togglePick(picked, id));
  const libraryFailed = library.isError && !exercises.length;
  const mealsOnly = shownTab === "meals";
  const plansTab = shownTab === "plans";
  const nothingToShow = ready && !dailyWait && !items.length;
  const covered = !!like || searching;
  // The meal quiz card shows a meal this member may see: the first dinner of their own list.
  const quizMeal = meals?.find((m) => m.t === "d") ?? meals?.[0];

  return (
    <div className="redesign-step3">
      <div
        ref={scroll}
        data-scroll-root
        className="xw-root"
        inert={covered}
        aria-hidden={covered ? true : undefined}
      >
        <header className="xw-head pt-new-top">
          <h1 className="sr-only">Discover</h1>
          <div className="xw-top">
            <div className="xw-tabs" role="tablist" aria-label="Discover">
              {tabs.map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  id={`xw-tab-${t}`}
                  aria-selected={shownTab === t}
                  aria-controls="xw-panel"
                  className="xw-tab"
                  onClick={() => (t === shownTab ? toTop() : setTab(t))}
                >
                  {TAB_LABEL[t]}
                </button>
              ))}
            </div>
            <button type="button" className="xw-search" aria-label="Search" onClick={openSearch}>
              <Search size={20} aria-hidden />
            </button>
          </div>
          <div className="xw-chips" role="group" aria-label="Filters">
            {chipsFor(shownTab, activeChips, viewer).map((c) => (
              <button
                key={c.id}
                type="button"
                className="dx-chip xw-chip"
                aria-pressed={activeChips.includes(c.id)}
                onClick={() => setChips(toggleChip(activeChips, c.id))}
              >
                {c.label}
              </button>
            ))}
          </div>
        </header>
        <PullToRefresh
          scrollRef={scroll}
          onRefresh={() =>
            refetchKeys(queryClient, [
              [...exploreMealsKey(userId)],
              [...explorePlanPhotosKey(userId)],
              [...EXERCISE_LIBRARY_KEY],
              ...REFRESH_KEYS,
            ])
          }
        >
          <div id="xw-panel" role="tabpanel" aria-labelledby={`xw-tab-${shownTab}`}>
            {plansTab && (
              <div className="xw-quiz" data-one={!mealsOn}>
                <button type="button" className="xw-quiz-card" onClick={() => openQuiz("workout")}>
                  <img
                    src={planPhotoUrl(WORKOUT_QUIZ_PHOTO[0], "m")}
                    alt=""
                    decoding="async"
                    style={{ objectPosition: `${WORKOUT_QUIZ_PHOTO[1]}% 50%` }}
                  />
                  <span className="xw-quiz-fade" aria-hidden />
                  <span className="xw-quiz-text">
                    <strong>Workout plan quiz</strong>
                    <span>4 questions</span>
                  </span>
                </button>
                {mealsOn && (
                  <button type="button" className="xw-quiz-card" onClick={() => openQuiz("meal")}>
                    {quizMeal && <img src={explorePhotoUrl(quizMeal.s, "m")} alt="" decoding="async" />}
                    <span className="xw-quiz-fade" aria-hidden />
                    <span className="xw-quiz-text">
                      <strong>Meal plan quiz</strong>
                      <span>5 questions</span>
                    </span>
                  </button>
                )}
              </div>
            )}
            {plansTab && plans.failed && !nothingToShow && (
              <p className="xw-note" role="alert">
                <strong>Some plans couldn't be loaded.</strong>{" "}
                <button type="button" className="xw-link" onClick={plans.refetch}>
                  Try again
                </button>
              </p>
            )}
            {mealsFailed && !mealsOnly && !plansTab && (
              <p className="xw-note" role="alert">
                <strong>Meals couldn't be loaded.</strong> Showing exercises only.{" "}
                <button type="button" className="xw-link" onClick={() => void mealsQuery.refetch()}>
                  Try again
                </button>
              </p>
            )}
            {!ready || dailyWait ? (
              <div className="xw-grid" aria-busy aria-label="Loading">
                {SKELETON.map((cell, i) => (
                  <span
                    key={i}
                    className="xw-tile"
                    data-kind="skeleton"
                    style={{
                      gridColumn: `${cell.col} / span ${cell.big ? 2 : 1}`,
                      gridRow: `${cell.row} / span ${cell.big ? 2 : 1}`,
                    }}
                  />
                ))}
              </div>
            ) : mealsFailed && mealsOnly ? (
              <div className="xw-empty" role="alert">
                <h2>Meals couldn't be loaded</h2>
                <p>
                  We only show meals once we know what you avoid. Check your connection and try
                  again.
                </p>
                <button type="button" onClick={() => void mealsQuery.refetch()}>
                  Try again
                </button>
              </div>
            ) : plansTab && nothingToShow && plans.failed ? (
              <div className="xw-empty" role="alert">
                <h2>Couldn't load plans</h2>
                <p>Check your connection and try again.</p>
                <button type="button" onClick={plans.refetch}>
                  Try again
                </button>
              </div>
            ) : nothingToShow && libraryFailed && !activeChips.length && !plansTab ? (
              <div className="xw-empty" role="alert">
                <h2>Couldn't load this</h2>
                <p>Check your connection and try again.</p>
                <button
                  type="button"
                  onClick={() => {
                    void library.refetch();
                    void mealsQuery.refetch();
                  }}
                >
                  Try again
                </button>
              </div>
            ) : nothingToShow ? (
              <div className="xw-empty">
                <h2>Nothing fits all of those</h2>
                {activeChips.length > 0 && (
                  <button type="button" onClick={() => setChips([])}>
                    Clear filters
                  </button>
                )}
              </div>
            ) : (
              <div className="xw-grid">
                {items.slice(0, shown).map((item, i) => (
                  <ExploreTile
                    key={item.key}
                    item={item}
                    cell={cells[i]!}
                    timeFilter={timeFilter}
                    hero={!like && hero === item.key}
                    onOpen={open}
                  />
                ))}
              </div>
            )}
            <div ref={sentinel} aria-hidden style={{ height: 1 }} />
          </div>
        </PullToRefresh>
      </div>
      {searching && (
        <div
          data-scroll-root
          className="xs-root"
          inert={!!like}
          aria-hidden={like ? true : undefined}
        >
          <header className="xs-head pt-new-top">
            <label className="p5-search p5-search-open">
              <Search size={18} aria-hidden />
              <input
                autoFocus
                placeholder="Search everything"
                aria-label="Search exercises, workouts, plans, meals and people"
                enterKeyHint="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") window.dispatchEvent(new Event("discover-search-submit"));
                }}
              />
              {query && (
                <button
                  type="button"
                  className="xs-clear"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                >
                  <X size={18} aria-hidden />
                </button>
              )}
            </label>
            <button type="button" className="xs-cancel" onClick={closeSearch}>
              Cancel
            </button>
          </header>
          <DiscoverSearch
            query={query}
            onQuery={setQuery}
            plans={catalog.data ?? []}
            wallPlans={plans.all}
            meals={meals}
            wallExercises={exercises}
            daily={daily.wall ?? []}
            dailyLoading={!daily.done}
            picked={picked}
            onPicked={setExplorePicks}
            showTray={!like}
            onLike={open}
            onWorkout={setSheet}
          />
        </div>
      )}
      {sheet && <DiscoverWorkoutSheet card={sheet} onClose={() => setSheet(null)} />}
      {like && (
        <MoreLikeThis
          likeKey={like}
          meals={meals}
          mealsState={!mealsOn ? "off" : mealsLoading ? "loading" : mealsFailed ? "failed" : "ok"}
          exercises={exercises}
          exercisesLoading={library.isPending}
          plans={plans.all}
          plansLoading={plans.loading}
          workouts={workouts}
          workoutsLoading={community.isPending}
          daily={daily}
          wallChips={activeChips}
          picked={picked}
          onTogglePick={togglePicked}
          onLeave={(key) => setHero(key)}
        />
      )}
      {!(searching && !like) && (
        <PickTray
          picks={picks}
          layout={null}
          compact={short && !!like}
          onToggle={togglePicked}
          onClear={() => setExplorePicks([])}
          onAdd={() => setAdding(true)}
        />
      )}
      {adding && (
        <AddPicksSheet
          picks={picks}
          layout={null}
          onClose={() => setAdding(false)}
          onAdded={() => {
            setAdding(false);
            setExplorePicks([]);
          }}
        />
      )}
    </div>
  );
}
