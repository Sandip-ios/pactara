import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { Check, Heart, Plus, X } from "lucide-react";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { mealLineParts, type WallMeal } from "@/lib/explore/explore-meals";
import { explorePhotoUrl } from "@/lib/explore/explore-photos";
import {
  exerciseChoices,
  indexAfterChoice,
  mealChoices,
  type Choice,
} from "@/lib/explore/explore-similar";
import { exploreMemory } from "@/lib/explore/explore-state";
import { exerciseLineParts, lineRows, type WallExercise } from "@/lib/explore/explore-wall";
import { useBack } from "@/lib/use-back";
import { useLightStatusBar } from "@/lib/use-light-status-bar";
import { useSaveRecipe } from "./use-save-recipe";

type Entry =
  | { kind: "meal"; key: string; meal: WallMeal }
  | { kind: "exercise"; key: string; ex: WallExercise };
const nameOf = (e: Entry) => (e.kind === "meal" ? e.meal.n : e.ex.name);

function Slide({
  entry,
  index,
  total,
  current,
  load,
  reduced,
  onPick,
}: {
  entry: Entry;
  index: number;
  total: number;
  current: boolean;
  load: boolean;
  reduced: boolean;
  onPick: () => void;
}) {
  const [in1, setIn1] = useState(false);
  const [in2, setIn2] = useState(false);
  const hero = current ? { viewTransitionName: "xw-hero" } : undefined;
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
        {entry.kind === "meal" ? (
          load && (
            <img
              src={explorePhotoUrl(entry.meal.s, "m")}
              alt=""
              draggable={false}
              decoding="async"
              className="xl-plate"
              style={hero}
              data-in={in1}
              onLoad={() => setIn1(true)}
            />
          )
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
  wallChips: readonly string[];
  picked: readonly string[];
  onTogglePick: (id: string) => void;
  /** Closing: the tile the picture shrinks back to (only the one that was tapped), or null. */
  onLeave: (heroKey: string | null) => void;
}) {
  const kind = likeKey.startsWith("m.") ? "meal" : "exercise";
  const id = likeKey.slice(2);
  useHideBottomTabs(true, false);
  useLightStatusBar(kind === "meal");
  const router = useRouter();
  const goBack = useBack({ to: "/discover/explore" });
  // The recipe page's small code is fetched while they swipe, so "See recipe" opens at once
  // and, without a connection, shows its own "Try again" instead of the browser's error page.
  useEffect(() => {
    if (kind !== "meal") return;
    void router
      .preloadRoute({ to: "/discover/explore/recipe/$slug", params: { slug: id } })
      .catch(() => {});
  }, [router, kind, id]);
  const save = useSaveRecipe();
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
  }, [kind, id, meals, exercises, chipsAtOpen]);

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
      const pull = (-Math.sign(p) * near * 14).toFixed(1);
      turn.style.transform = `translateX(${pull}%) scale(${(1 - 0.24 * near).toFixed(3)})${turn.dataset["turn"] === "1" ? ` rotate(${(p * 70).toFixed(1)}deg)` : ""}`;
      if (kind === "exercise") turn.style.opacity = (1 - 0.6 * near).toFixed(2);
    });
    return Math.max(0, Math.min(slides.length - 1, Math.round(at)));
  }, [kind]);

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
  });
  useEffect(() => {
    const el = swiper.current;
    if (!el) return;
    let frame = 0;
    const onScroll = () => {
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
  }, [paint, hasList]);
  useEffect(() => {
    if (choice && current)
      exploreMemory.like[likeKey] = { choice: choice.id, current: current.key };
  }, [likeKey, choice, current]);

  const go = useCallback(
    (to: number) => {
      const el = swiper.current;
      const w = el?.querySelector<HTMLElement>(".xl-slide")?.offsetWidth ?? 0;
      if (!el || !w) return;
      el.scrollTo({
        left: Math.max(0, Math.min(items.length - 1, to)) * w,
        behavior: reduced ? "auto" : "smooth",
      });
    },
    [items.length, reduced],
  );
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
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
    const waiting = kind === "meal" ? mealsState === "loading" : exercisesLoading;
    const text = waiting
      ? "Loading"
      : kind === "meal" && mealsState === "failed"
        ? "Meals couldn't be loaded. Go back and try again."
        : kind === "meal"
          ? "This meal isn't available."
          : "This exercise isn't available.";
    return (
      <div
        className="xl-root"
        data-kind={kind}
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
    current.kind === "meal" ? mealLineParts(current.meal) : exerciseLineParts(current.ex);
  const saved = current.kind === "meal" && !!current.meal.h;
  const isPicked = current.kind === "exercise" && picked.includes(current.ex.id);

  return (
    <div
      className="xl-root"
      data-kind={kind}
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
              <Heart size={24} fill={saved ? "currentColor" : "none"} aria-hidden />
            </button>
            <Link
              to="/discover/explore/recipe/$slug"
              params={{ slug: current.meal.s }}
              className="xl-main"
            >
              See recipe
            </Link>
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
    </div>
  );
}
