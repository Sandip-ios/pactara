import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bookmark, Check, Plus, X } from "lucide-react";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { saveDiscoverWorkout } from "@/lib/discover-page.functions";
import { MY_WORKOUTS_KEY, refreshLibrarySoon } from "@/lib/exercise-library";
import { planKey, planLineParts, type WallPlan } from "@/lib/explore/explore-plans";
import { mealLineParts, type WallMeal } from "@/lib/explore/explore-meals";
import {
  canLoadSharpMealPhoto,
  explorePhotoUrl,
  type MealPhotoConnection,
} from "@/lib/explore/explore-photos";
import {
  dailyChoices,
  exerciseChoices,
  indexAfterChoice,
  mealChoices,
  planChoices,
  workoutChoices,
  type Choice,
} from "@/lib/explore/explore-similar";
import { exploreMemory } from "@/lib/explore/explore-state";
import {
  dailyKey,
  dailyLineParts,
  exerciseLineParts,
  lineRows,
  workoutKey,
  workoutLineParts,
  type WallDaily,
  type WallExercise,
  type WallWorkout,
} from "@/lib/explore/explore-wall";
import type { ExploreDaily } from "./use-explore-daily";
import { DiscoverWorkoutSheet } from "../DiscoverWorkoutSheet";
import { newToast } from "../new-toast";
import { PlanArt, WorkoutArt } from "./ExploreTile";
import { useBack } from "@/lib/use-back";
import { useLightStatusBar } from "@/lib/use-light-status-bar";
import { recipePhotoUrl } from "@/lib/meal-plans/recipe-photos";
import { useSaveRecipe } from "./use-save-recipe";

// The viewer Home opens today's workouts in, with its own Start and Save. Loaded when "See workout" is tapped.
const DailyViewer = lazy(() =>
  import("../home/DailyWorkoutViewer").then((m) => ({ default: m.DailyWorkoutViewer })),
);

type Entry =
  | { kind: "meal"; key: string; meal: WallMeal }
  | { kind: "exercise"; key: string; ex: WallExercise }
  | { kind: "plan"; key: string; plan: WallPlan }
  | { kind: "workout"; key: string; workout: WallWorkout }
  | { kind: "daily"; key: string; daily: WallDaily };
const nameOf = (e: Entry) =>
  e.kind === "meal"
    ? e.meal.n
    : e.kind === "exercise"
      ? e.ex.name
      : e.kind === "plan"
        ? e.plan.name
        : e.kind === "daily"
          ? e.daily.name
          : e.workout.name;
/** What each kind of screen is, from the first letter of its address. */
const KIND = {
  m: "meal",
  e: "exercise",
  p: "plan",
  n: "plan",
  w: "workout",
  d: "daily",
} as const;
type Kind = (typeof KIND)[keyof typeof KIND];
/** One of today's workouts looks like a member's workout: light blue, a white card with the drawings. */
type Look = Exclude<Kind, "daily">;
/** How much smaller the neighbors are. Plans are tall cards that only peek in a little. */
const SHRINK: Record<Look, number> = { meal: 0.24, exercise: 0.24, plan: 0.14, workout: 0.2 };

function Slide({
  entry,
  index,
  total,
  current,
  load,
  reduced,
  sharp,
  onMealPhoto,
  onPick,
}: {
  entry: Entry;
  index: number;
  total: number;
  current: boolean;
  load: boolean;
  reduced: boolean;
  /** The already decoded 720px meal photo, only while this meal is in the middle. */
  sharp?: string;
  onMealPhoto: (key: string) => void;
  onPick: () => void;
}) {
  const [in1, setIn1] = useState(false);
  const [in2, setIn2] = useState(false);
  const mediumRef = useRef<HTMLImageElement>(null);
  const hero = current ? { viewTransitionName: "xw-hero" } : undefined;
  useEffect(() => {
    const image = mediumRef.current;
    if (!image?.complete) return;
    // A cached image can finish before hydration and never fire onLoad. Treat it as ready too.
    if (image.naturalWidth > 0) setIn1(true);
    onMealPhoto(entry.key);
  }, [entry.key, load, onMealPhoto]);
  return (
    <button
      type="button"
      className="xl-slide"
      data-current={current}
      aria-current={current ? "true" : undefined}
      aria-label={`${nameOf(entry)}, ${index + 1} of ${total}`}
      tabIndex={current ? 0 : -1}
      onClick={onPick}
    >
      <span
        className="xl-turn"
        data-turn={entry.kind === "meal" && !entry.meal.f.includes("g") && !reduced ? "1" : "0"}
      >
        {entry.kind === "plan" ? (
          <span className="xl-card" style={hero}>
            <PlanArt plan={entry.plan} size="m" load={load} />
            {entry.plan.mine && <span className="xl-tag">Your plan</span>}
            {entry.plan.match && <span className="xl-tag">Your match</span>}
          </span>
        ) : entry.kind === "daily" ? (
          <span className="xl-card xl-wcard" data-cover={false} style={hero}>
            <WorkoutArt workout={entry.daily} load={load} />
          </span>
        ) : entry.kind === "workout" ? (
          <span className="xl-card xl-wcard" data-cover={!entry.workout.drawings.length} style={hero}>
            <WorkoutArt workout={entry.workout} load={load} />
          </span>
        ) : entry.kind === "meal" ? (
          <>
            {load && (
              <img
                ref={mediumRef}
                src={explorePhotoUrl(entry.meal.s, "m")}
                alt=""
                draggable={false}
                decoding="async"
                className="xl-plate"
                style={sharp ? undefined : hero}
                data-in={in1}
                onLoad={() => {
                  setIn1(true);
                  onMealPhoto(entry.key);
                }}
                onError={() => onMealPhoto(entry.key)}
              />
            )}
            {sharp && (
              <img
                src={sharp}
                alt=""
                draggable={false}
                decoding="async"
                className="xl-plate xl-plate-sharp"
                style={hero}
                data-in="true"
              />
            )}
          </>
        ) : (
          <span className="xw-draw" style={hero}>
            {load && (
              <img
                src={entry.ex.img}
                alt=""
                draggable={false}
                decoding="async"
                data-in={in1}
                onLoad={() => setIn1(true)}
              />
            )}
            {current && entry.ex.img2 && (
              <img
                src={entry.ex.img2}
                alt=""
                draggable={false}
                decoding="async"
                className="xw-b"
                data-in={in2}
                onLoad={() => setIn2(true)}
              />
            )}
          </span>
        )}
      </span>
    </button>
  );
}

/**
 * The line under the name: "25 min · 500 cal · 46 g protein". The values are measured and put
 * on rows here, so a dot only ever sits between two values of the same row (a wrapped row never
 * starts or ends with one) and the rows stay centered.
 */
function PartsLine({ parts }: { parts: string[] }) {
  const line = useRef<HTMLParagraphElement>(null);
  const [rows, setRows] = useState<number[][]>(() => [parts.map((_, i) => i)]);
  const text = parts.join("\n");
  useLayoutEffect(() => {
    const el = line.current;
    if (!el) return;
    const measure = () => {
      const sizes = [...el.querySelectorAll<HTMLElement>(".xl-measure > span")].map(
        (s) => s.getBoundingClientRect().width,
      );
      const dot = sizes.pop() ?? 0;
      const next = lineRows(sizes, dot, el.clientWidth);
      setRows((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    void document.fonts?.ready.then(measure);
    return () => watch.disconnect();
  }, [text]);
  return (
    <p className="xl-line" ref={line}>
      <span className="xl-measure" aria-hidden>
        {parts.map((p) => (
          <span key={p}>{p}</span>
        ))}
        <span className="xl-dot">·</span>
      </span>
      {rows.map((row) => (
        <span className="xl-row" key={row.join(",")}>
          {row.map((at, i) => (
            <span key={at}>
              {i > 0 && (
                <span className="xl-dot" aria-hidden>
                  ·
                </span>
              )}
              {parts[at]}
            </span>
          ))}
        </span>
      ))}
    </p>
  );
}

export function MoreLikeThis({
  likeKey,
  meals,
  mealsState,
  exercises,
  exercisesLoading,
  plans,
  plansLoading,
  workouts,
  workoutsLoading,
  daily,
  wallChips,
  picked,
  onTogglePick,
  onLeave,
}: {
  likeKey: string;
  meals: readonly WallMeal[] | null;
  mealsState: "off" | "loading" | "failed" | "ok";
  exercises: readonly WallExercise[];
  exercisesLoading: boolean;
  /** Every plan the member can reach, their current ones included. */
  plans: readonly WallPlan[];
  plansLoading: boolean;
  /** Members' workouts loaded so far. */
  workouts: readonly WallWorkout[];
  workoutsLoading: boolean;
  /** Today's workouts by muscle, and what the viewer needs to open one. */
  daily: ExploreDaily;
  wallChips: readonly string[];
  picked: readonly string[];
  onTogglePick: (id: string) => void;
  /** Closing: the tile the picture shrinks back to (only the one that was tapped), or null. */
  onLeave: (heroKey: string | null) => void;
}) {
  const kind: Kind = KIND[likeKey.charAt(0) as keyof typeof KIND] ?? "exercise";
  const look: Look = kind === "daily" ? "workout" : kind;
  const id = likeKey.slice(2);
  useHideBottomTabs(true, false);
  // Light status bar text on the dark screens (meals, plans), dark text on the blue ones.
  useLightStatusBar(kind === "meal" || kind === "plan");
  const router = useRouter();
  const goBack = useBack({ to: "/groups" });
  // The recipe page's small code is fetched while they swipe, so "See recipe" opens at once
  // and, without a connection, shows its own "Try again" instead of the browser's error page.
  useEffect(() => {
    if (kind === "meal")
      void router
        .preloadRoute({ to: "/discover/explore/recipe/$slug", params: { slug: id } })
        .catch(() => {});
    else if (likeKey.startsWith("p."))
      void router.preloadRoute({ to: "/plans/$slug", params: { slug: id } }).catch(() => {});
    else if (likeKey.startsWith("n."))
      void router.preloadRoute({ to: "/meal-plans/$slug", params: { slug: id } }).catch(() => {});
  }, [router, kind, id, likeKey]);
  const save = useSaveRecipe();
  // A member's workout is saved the way Discover always saved one: a copy in their own workouts.
  const queryClient = useQueryClient();
  const saveWorkoutFn = useServerFn(saveDiscoverWorkout);
  const [savedCodes, setSavedCodes] = useState<string[]>([]);
  const [sheet, setSheet] = useState<WallWorkout | null>(null);
  /** Today's workout open in the viewer; swiping there stays within Discover's own list. */
  const [viewing, setViewing] = useState<string | null>(null);
  const saveWorkout = useMutation({
    networkMode: "always",
    mutationFn: (code: string) => saveWorkoutFn({ data: { code } }),
    onSuccess: (result, code) => {
      if (result.status !== "saved") {
        newToast("That workout isn't available anymore.");
        return;
      }
      setSavedCodes((codes) => [...codes, code]);
      newToast("Saved to your workouts");
      void queryClient.invalidateQueries({ queryKey: MY_WORKOUTS_KEY });
      void refreshLibrarySoon(queryClient);
      void queryClient.invalidateQueries({ queryKey: ["discover-workouts"] });
      void queryClient.invalidateQueries({ queryKey: ["discover-search"] });
    },
    onError: () => newToast("Couldn't save it. Try again."),
  });
  const [reduced] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [fade] = useState(
    () => typeof document !== "undefined" && typeof document.startViewTransition !== "function",
  );

  // The chips that were on when this opened: they stay this screen's extra choice even if the wall changes behind it.
  const [chipsAtOpen] = useState(() => [...wallChips]);
  const model = useMemo((): { choices: Choice<Entry>[]; open: string } | null => {
    if (kind === "meal") {
      const tapped = meals?.find((m) => m.s === id);
      if (!tapped || !meals) return null;
      const { choices, open } = mealChoices(tapped, meals, chipsAtOpen);
      return {
        open,
        choices: choices.map((c) => ({
          ...c,
          items: c.items.map((meal): Entry => ({ kind: "meal", key: `m.${meal.s}`, meal })),
        })),
      };
    }
    if (kind === "plan") {
      const tapped = plans.find((p) => planKey(p) === likeKey);
      if (!tapped) return null;
      const { choices, open } = planChoices(tapped, plans, chipsAtOpen);
      return {
        open,
        choices: choices.map((c) => ({
          ...c,
          items: c.items.map((plan): Entry => ({ kind: "plan", key: planKey(plan), plan })),
        })),
      };
    }
    if (kind === "daily") {
      const all = daily.wall ?? [];
      // A link from another day is not today's workout.
      const tapped = all.find((d) => dailyKey(d) === likeKey);
      if (!tapped) return null;
      const { choices, open } = dailyChoices(tapped, all);
      return {
        open,
        choices: choices.map((c) => ({
          ...c,
          items: c.items.map((d): Entry => ({ kind: "daily", key: dailyKey(d), daily: d })),
        })),
      };
    }
    if (kind === "workout") {
      // One found with search may not be among the wall's loaded ones: search handed it over.
      const tapped = workouts.find((w) => w.code === id) ?? exploreMemory.tapped[likeKey];
      if (!tapped) return null;
      const { choices, open } = workoutChoices(tapped, workouts);
      return {
        open,
        choices: choices.map((c) => ({
          ...c,
          items: c.items.map(
            (workout): Entry => ({ kind: "workout", key: workoutKey(workout.code), workout }),
          ),
        })),
      };
    }
    const tapped = exercises.find((e) => e.id === id);
    if (!tapped) return null;
    const { choices, open } = exerciseChoices(tapped, exercises, chipsAtOpen);
    return {
      open,
      choices: choices.map((c) => ({
        ...c,
        items: c.items.map((ex): Entry => ({ kind: "exercise", key: `e.${ex.id}`, ex })),
      })),
    };
  }, [kind, id, likeKey, meals, exercises, plans, workouts, daily.wall, chipsAtOpen]);

  const remembered = exploreMemory.like[likeKey];
  const [choiceId, setChoiceId] = useState<string | null>(remembered?.choice ?? null);
  const choice = model
    ? (model.choices.find((c) => c.id === choiceId) ??
      model.choices.find((c) => c.id === model.open) ??
      model.choices[0]!)
    : null;
  const items = choice?.items ?? [];
  const [index, setIndex] = useState(0);
  const current = items[Math.min(index, items.length - 1)];
  const hasList = !!choice;
  const swiper = useRef<HTMLDivElement>(null);
  const placed = useRef<string | null>(null);
  const seen = useRef(new Set<string>());
  const restTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [restedKey, setRestedKey] = useState<string | null>(null);
  const [mediumReady, setMediumReady] = useState<ReadonlySet<string>>(() => new Set<string>());
  const [sharpMeals, setSharpMeals] = useState<Record<string, string>>(() => ({
    ...exploreMemory.sharpMeals,
  }));
  const sharpTried = useRef(new Set<string>());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (restTimer.current) clearTimeout(restTimer.current);
    };
  }, []);
  const onMealPhoto = useCallback((key: string) => {
    setMediumReady((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);

  const paint = useCallback(() => {
    const el = swiper.current;
    if (!el) return;
    const slides = el.querySelectorAll<HTMLElement>(".xl-slide");
    const w = slides[0]?.offsetWidth ?? 0;
    if (!w) return;
    const at = el.scrollLeft / w;
    slides.forEach((slide, i) => {
      const p = i - at;
      if (Math.abs(p) > 2.5) return;
      const near = Math.min(1, Math.abs(p));
      const turn = slide.firstElementChild as HTMLElement | null;
      if (!turn) return;
      // Neighbors are about 24% smaller and sit a little closer, so the next one peeks in; plates turn about 70 degrees as they pass.
      const pull = (-Math.sign(p) * near * (look === "plan" ? 3 : 14)).toFixed(1);
      turn.style.transform = `translateX(${pull}%) scale(${(1 - SHRINK[look] * near).toFixed(3)})${turn.dataset["turn"] === "1" ? ` rotate(${(p * 70).toFixed(1)}deg)` : ""}`;
      if (look === "exercise" || look === "workout")
        turn.style.opacity = (1 - 0.6 * near).toFixed(2);
    });
    return Math.max(0, Math.min(slides.length - 1, Math.round(at)));
  }, [look]);

  /** A sharp upgrade starts only after the last scroll has rested on one meal for 300 ms. */
  const armRest = useCallback(() => {
    if (restTimer.current) clearTimeout(restTimer.current);
    setRestedKey(null);
    restTimer.current = setTimeout(() => {
      restTimer.current = null;
      const el = swiper.current;
      const w = el?.querySelector<HTMLElement>(".xl-slide")?.offsetWidth ?? 0;
      if (!el || !w) return;
      const at = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollLeft / w)));
      setRestedKey(items[at]?.key ?? null);
    }, 300);
  }, [items]);

  // Put the swiper on the right item when the list is new (first open, coming back, or another choice).
  // Runs after every render on purpose: `placed` makes it act only when the list is a new one.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = swiper.current;
    if (!el || !choice) return;
    const listKey = `${choice.id}:${items.length}`;
    if (placed.current === listKey) return;
    const wantKey = placed.current === null ? remembered?.current : current?.key;
    placed.current = listKey;
    const want = items.find((x) => x.key === wantKey);
    const at = indexAfterChoice(items, want, (a, b) => a.key === b.key);
    const w = el.querySelector<HTMLElement>(".xl-slide")?.offsetWidth ?? 0;
    el.scrollLeft = at * w;
    setIndex(at);
    paint();
    armRest();
  });
  useEffect(() => {
    const el = swiper.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
      armRest();
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const at = paint();
        if (at !== undefined) setIndex(at);
      });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      el.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [paint, hasList, armRest]);
  useEffect(() => {
    if (choice && current)
      exploreMemory.like[likeKey] = { choice: choice.id, current: current.key };
  }, [likeKey, choice, current]);

  const go = useCallback(
    (to: number) => {
      const el = swiper.current;
      const w = el?.querySelector<HTMLElement>(".xl-slide")?.offsetWidth ?? 0;
      if (!el || !w) return;
      armRest();
      el.scrollTo({
        left: Math.max(0, Math.min(items.length - 1, to)) * w,
        behavior: reduced ? "auto" : "smooth",
      });
    },
    [items.length, reduced, armRest],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A sheet or the viewer on top has the keys (Escape that just closed one is already used up).
      if (sheet || viewing || e.defaultPrevented) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        go(index + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(index - 1);
      } else if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const visibleMediumReady =
    kind !== "meal" ||
    [index - 1, index, index + 1].every((i) => {
      const item = items[i];
      return !item || item.kind !== "meal" || mediumReady.has(item.key);
    });
  const sharpUrl = current?.kind === "meal" ? recipePhotoUrl(current.meal.s) : null;
  const currentSharp = current?.kind === "meal" ? sharpMeals[current.meal.s] : undefined;
  useEffect(() => {
    if (
      !current ||
      current.kind !== "meal" ||
      !sharpUrl ||
      currentSharp ||
      restedKey !== current.key ||
      !visibleMediumReady
    )
      return;
    const connection = (navigator as Navigator & { connection?: MealPhotoConnection }).connection;
    if (!canLoadSharpMealPhoto(connection)) return;
    const slug = current.meal.s;
    if (sharpTried.current.has(slug)) return;
    sharpTried.current.add(slug);
    const image = new Image();
    image.src = sharpUrl;
    void image
      .decode()
      .then(() => {
        // Keep the decoded address for the visit even if the member has already swiped on.
        exploreMemory.sharpMeals[slug] = sharpUrl;
        if (mounted.current)
          setSharpMeals((prev) => (prev[slug] ? prev : { ...prev, [slug]: sharpUrl }));
      })
      .catch(() => {
        // The 520px photo stays in place; do not retry during this visit.
      });
  }, [current, sharpUrl, currentSharp, restedKey, visibleMediumReady]);

  const close = () => {
    const shrink =
      !reduced &&
      !!current &&
      current.key === likeKey &&
      typeof document.startViewTransition === "function";
    onLeave(shrink ? likeKey : null);
    if (shrink) router.shouldViewTransition = true;
    goBack();
  };

  const head = (
    <header className="xl-head pt-new-top">
      <button type="button" className="xl-x" aria-label="Close" onClick={close}>
        <X size={22} aria-hidden />
      </button>
      <h1>More like this</h1>
      <span aria-hidden />
    </header>
  );
  if (!model || !choice || !current) {
    const waiting =
      kind === "meal"
        ? mealsState === "loading"
        : kind === "plan"
          ? plansLoading
          : kind === "workout"
            ? workoutsLoading
            : kind === "daily"
              ? !daily.done && id.endsWith(`_${daily.today}`)
              : exercisesLoading;
    const text = waiting
      ? "Loading"
      : kind === "meal" && mealsState === "failed"
        ? "Meals couldn't be loaded. Go back and try again."
        : kind === "meal"
          ? "This meal isn't available."
          : kind === "plan"
            ? "This plan isn't available."
            : kind === "workout" || kind === "daily"
              ? "This workout isn't available."
              : "This exercise isn't available.";
    return (
      <div
        className="xl-root"
        data-kind={look}
        data-fade={fade}
        role="dialog"
        aria-modal
        aria-label="More like this"
      >
        {head}
        <div className="xl-missing" role={waiting ? "status" : "alert"}>
          <p>{text}</p>
        </div>
      </div>
    );
  }
  for (let i = index - 1; i <= index + 1; i++) {
    const x = items[i];
    if (x) seen.current.add(x.key);
  }
  const parts =
    current.kind === "meal"
      ? mealLineParts(current.meal)
      : current.kind === "exercise"
        ? exerciseLineParts(current.ex)
        : current.kind === "plan"
          ? planLineParts(current.plan)
          : current.kind === "daily"
            ? dailyLineParts(current.daily)
            : workoutLineParts(current.workout);
  const workoutSaved =
    current.kind === "workout" &&
    (!!current.workout.myCopyId || savedCodes.includes(current.workout.code));
  const saved = current.kind === "meal" && !!current.meal.h;
  const isPicked = current.kind === "exercise" && picked.includes(current.ex.id);

  return (
    <div
      className="xl-root"
      data-kind={look}
      data-fade={fade}
      role="dialog"
      aria-modal
      aria-label="More like this"
    >
      {head}
      <div className="xl-choices" role="group" aria-label="Show">
        {model.choices.map((c) => (
          <button
            key={c.id}
            type="button"
            className="xl-choice"
            aria-pressed={c.id === choice.id}
            onClick={() => setChoiceId(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>
      <div className="xl-stage">
        {current.kind === "meal" && (
          <span
            className="xl-glow"
            aria-hidden
            style={{
              background: `radial-gradient(circle, #${current.meal.c} 0%, #${current.meal.c}00 68%)`,
            }}
          />
        )}
        <div
          ref={swiper}
          className="xl-swiper"
          role="group"
          aria-roledescription="carousel"
          aria-label={`${choice.label}, ${items.length} ${items.length === 1 ? "result" : "results"}`}
        >
          <span className="xl-pad" aria-hidden />
          {items.map((entry, i) => (
            // Pictures: the one on screen and one on each side. Ones already shown stay.
            <Slide
              key={entry.key}
              entry={entry}
              index={i}
              total={items.length}
              current={i === index}
              load={Math.abs(i - index) <= 1 || seen.current.has(entry.key)}
              reduced={reduced}
              sharp={entry.kind === "meal" && i === index ? sharpMeals[entry.meal.s] : undefined}
              onMealPhoto={onMealPhoto}
              onPick={() => {
                if (i !== index) go(i);
              }}
            />
          ))}
          <span className="xl-pad" aria-hidden />
        </div>
      </div>
      <div className="xl-text" aria-live="polite">
        <h2 className="xl-name">{nameOf(current)}</h2>
        <PartsLine parts={parts} />
      </div>
      <div className="xl-actions">
        {current.kind === "meal" ? (
          <>
            <button
              type="button"
              className="xl-round"
              aria-pressed={saved}
              aria-label={
                saved
                  ? `Remove ${current.meal.n} from my meals`
                  : `Save ${current.meal.n} to my meals`
              }
              disabled={save.isPending}
              onClick={() => save.mutate({ slug: current.meal.s, save: !saved })}
            >
              <Bookmark size={24} fill={saved ? "currentColor" : "none"} aria-hidden />
            </button>
            <Link
              to="/discover/explore/recipe/$slug"
              params={{ slug: current.meal.s }}
              className="xl-main"
            >
              See recipe
            </Link>
          </>
        ) : current.kind === "plan" ? (
          // Plans have no saving anywhere in the app, so there is no round button: See plan takes the row.
          current.plan.kind === "workout" ? (
            <Link
              to="/plans/$slug"
              params={{ slug: current.plan.slug }}
              className="xl-main xl-wide"
            >
              See plan
            </Link>
          ) : (
            <Link
              to="/meal-plans/$slug"
              params={{ slug: current.plan.slug }}
              className="xl-main xl-wide"
            >
              See plan
            </Link>
          )
        ) : current.kind === "daily" ? (
          // The viewer's own Save keeps no saved state to show here, so there is no bookmark: See workout takes the row.
          <button
            type="button"
            className="xl-main xl-wide"
            onClick={() => setViewing(current.daily.focus)}
          >
            See workout
          </button>
        ) : current.kind === "workout" ? (
          <>
            <button
              type="button"
              className="xl-round"
              aria-pressed={workoutSaved}
              aria-label={
                workoutSaved
                  ? `${current.workout.name} is in your workouts`
                  : `Save ${current.workout.name} to my workouts`
              }
              disabled={saveWorkout.isPending}
              onClick={() =>
                workoutSaved
                  ? newToast("It's already in your workouts")
                  : saveWorkout.mutate(current.workout.code)
              }
            >
              <Bookmark size={24} fill={workoutSaved ? "currentColor" : "none"} aria-hidden />
            </button>
            <button type="button" className="xl-main" onClick={() => setSheet(current.workout)}>
              See workout
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="xl-round"
              aria-pressed={isPicked}
              aria-label={
                isPicked
                  ? `Remove ${current.ex.name} from your picks`
                  : `Add ${current.ex.name} to your picks`
              }
              onClick={() => onTogglePick(current.ex.id)}
            >
              {isPicked ? (
                <Check size={24} strokeWidth={3} aria-hidden />
              ) : (
                <Plus size={26} aria-hidden />
              )}
            </button>
            <Link
              to="/exercises/$exerciseId"
              params={{ exerciseId: current.ex.id }}
              search={{ tab: "howto" }}
              className="xl-main"
            >
              See how to do it
            </Link>
          </>
        )}
      </div>
      {sheet && <DiscoverWorkoutSheet card={sheet} onClose={() => setSheet(null)} />}
      {viewing && daily.userId && (
        <Suspense fallback={null}>
          <DailyViewer
            cards={daily.cards}
            openKey={viewing}
            userId={daily.userId}
            today={daily.today}
            onOpenKey={setViewing}
            onClose={() => setViewing(null)}
            // Looking at or starting one here leaves today's pick on Home as it is.
            onPickToday={() => undefined}
          />
        </Suspense>
      )}
    </div>
  );
}
