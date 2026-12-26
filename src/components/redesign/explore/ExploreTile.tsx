import { memo, useEffect, useRef, useState } from "react";
import { Layers } from "lucide-react";
import { useNearScreen } from "@/lib/near-screen";
import { coverThumb } from "@/lib/plan-filters";
import { explorePhotoUrl } from "@/lib/explore/explore-photos";
import { mealTileLabel } from "@/lib/explore/explore-meals";
import { planPhotoUrl, planSpoken, planTileSub, type WallPlan } from "@/lib/explore/explore-plans";
import {
  dailyNeedsText,
  dailyTileSub,
  muscleLabel,
  workoutBy,
  type Cell,
  type WallItem,
  type WallWorkout,
} from "@/lib/explore/explore-wall";

/** True while the element is on the screen itself; big exercise tiles only move then. */
function useOnScreen(ref: React.RefObject<Element | null>, on: boolean): boolean {
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!on || !el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) =>
      setSeen(entries.some((e) => e.isIntersecting)),
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, on]);
  return on && seen;
}

/** Tiles load their picture up to one screen ahead (and three quarters of a screen behind). */
const TILE_MARGIN = "75% 0px 100% 0px";

/**
 * On a slow connection every picture shares one thin line, so the ones on the screen go first:
 * pictures ahead of the screen wait until none on the screen is still loading (or 6 seconds).
 */
let loadingOnScreen = 0;
const waiting = new Set<() => void>();
function onScreenStarted() {
  loadingOnScreen += 1;
}
function onScreenDone() {
  loadingOnScreen = Math.max(0, loadingOnScreen - 1);
  if (!loadingOnScreen) for (const go of [...waiting]) go();
}
function useTurn(near: boolean, onScreen: boolean): boolean {
  const [go, setGo] = useState(false);
  useEffect(() => {
    if (!near || go || onScreen) return;
    if (!loadingOnScreen) {
      setGo(true);
      return;
    }
    const start = () => setGo(true);
    waiting.add(start);
    const timer = setTimeout(start, 6000);
    return () => {
      waiting.delete(start);
      clearTimeout(timer);
    };
  }, [near, onScreen, go]);
  // On the screen: at once, in the same pass, so the ones ahead see it loading and wait.
  return near && (onScreen || go);
}

function Picture({
  src,
  className,
  high,
  x,
}: {
  src: string;
  className: string;
  high: boolean;
  /** Where the subject sits, left to right in %, when the photo is cropped. */
  x?: number;
}) {
  const [loaded, setLoaded] = useState(false);
  // An on-screen picture holds back the ones ahead until it has arrived (or failed, or left).
  useEffect(() => {
    if (!high) return;
    let done = false;
    const finish = () => {
      if (!done) onScreenDone();
      done = true;
    };
    onScreenStarted();
    const img = new Image();
    img.onload = finish;
    img.onerror = finish;
    img.src = src;
    return finish;
  }, [src, high]);
  return (
    <img
      src={src}
      alt=""
      decoding="async"
      fetchPriority={high ? "high" : "auto"}
      draggable={false}
      className={className}
      data-in={loaded}
      onLoad={() => setLoaded(true)}
      {...(x === undefined ? {} : { style: { objectPosition: `${x}% 50%` } })}
    />
  );
}

/**
 * A plan's picture. Workout plan: our own purple photo, cropped around its subject. Meal plan:
 * four of its meals in a 2 x 2 grid (the server only sends meals this member may see); with
 * fewer than four, the first one alone. Nothing to show: the dark tile itself.
 */
export function PlanArt({
  plan,
  size,
  load,
  high = false,
}: {
  plan: WallPlan;
  size: "s" | "m";
  load: boolean;
  high?: boolean;
}) {
  if (!load) return null;
  if (plan.kind === "workout")
    return plan.photo ? (
      <Picture
        src={planPhotoUrl(plan.photo[0], size)}
        className="xw-photo"
        high={high}
        x={plan.photo[1]}
      />
    ) : null;
  const photos = plan.photos ?? [];
  if (photos.length >= 4)
    return (
      <span className="xw-quad">
        {photos.slice(0, 4).map((slug) => (
          <span key={slug}>
            <Picture
              src={explorePhotoUrl(slug, size === "m" ? "m" : "s")}
              className="xw-photo"
              high={high}
            />
          </span>
        ))}
      </span>
    );
  return photos[0] ? (
    <Picture src={explorePhotoUrl(photos[0], size)} className="xw-photo" high={high} />
  ) : null;
}

/** A member's workout: its first four exercise drawings in a 2 x 2 grid (fewer: larger and centered), else its own cover. */
export function WorkoutArt({
  workout,
  load,
  high = false,
}: {
  /** The drawings; a member's workout without any shows its own cover. */
  workout: Pick<WallWorkout, "drawings"> & { coverUrl?: string | null };
  load: boolean;
  high?: boolean;
}) {
  if (!load) return null;
  if (!workout.drawings.length) {
    const cover = coverThumb(workout.coverUrl ?? null, 520);
    return cover ? <Picture src={cover} className="xw-photo" high={high} /> : null;
  }
  return (
    <span className="xw-dgrid" data-n={workout.drawings.length}>
      {workout.drawings.map((src, i) => (
        <span key={`${src}-${i}`}>
          <Picture src={src} className="" high={high} />
        </span>
      ))}
    </span>
  );
}

export const ExploreTile = memo(function ExploreTile({
  item,
  cell,
  timeFilter,
  hero,
  onOpen,
}: {
  item: WallItem;
  cell: Cell;
  /** A time chip is on: meal tiles show the time. */
  timeFilter: boolean;
  /** The picture that grows into More like this (and shrinks back). */
  hero: boolean;
  onOpen: (key: string) => void;
}) {
  const ref = useRef<HTMLButtonElement & HTMLSpanElement>(null);
  const { near: close, onScreen } = useNearScreen(ref, TILE_MARGIN);
  const near = useTurn(close, onScreen);
  const moves =
    cell.big &&
    ((item.kind === "exercise" && !!item.ex.img2) || (item.kind === "daily" && !!item.daily.img2));
  const playing = useOnScreen(ref, moves && near);
  const span = cell.big ? 2 : 1;
  const style = { gridColumn: `${cell.col} / span ${span}`, gridRow: `${cell.row} / span ${span}` };
  const heroStyle = hero ? { viewTransitionName: "xw-hero" } : undefined;
  if (item.kind === "meal") {
    const m = item.meal;
    const label = cell.big ? m.n : mealTileLabel(m, timeFilter);
    return (
      <button
        ref={ref}
        type="button"
        className="xw-tile"
        data-kind="meal"
        data-big={cell.big}
        style={style}
        aria-label={cell.big ? `${m.n}, meal` : `${m.n}, ${label}`}
        onClick={() => onOpen(item.key)}
      >
        <span className="absolute inset-0" style={heroStyle}>
          {near && (
            <Picture
              src={explorePhotoUrl(m.s, cell.big ? "m" : "s")}
              className="xw-photo"
              high={onScreen}
            />
          )}
        </span>
        <span className="xw-fade" aria-hidden />
        <span className="xw-label" aria-hidden>
          {label}
        </span>
      </button>
    );
  }
  if (item.kind === "hold")
    return <span ref={ref} className="xw-tile" data-kind="hold" data-holds={item.holds} style={style} aria-hidden />;
  if (item.kind === "daily") {
    const d = item.daily;
    return (
      <button
        ref={ref}
        type="button"
        className="xw-tile"
        data-kind="daily"
        data-needs={d.needs ?? undefined}
        data-big={cell.big}
        data-play={playing}
        style={style}
        aria-label={[`${d.name}, today's workout, ${d.minutes} min`, dailyNeedsText(d)?.toLowerCase()].filter(Boolean).join(", ")}
        onClick={() => onOpen(item.key)}
      >
        <span className="xw-draw" style={heroStyle}>
          {near && d.img && <Picture src={d.img} className="" high={onScreen} />}
          {near && moves && <Picture src={d.img2!} className="xw-b" high={false} />}
        </span>
        <Layers className="xw-stack" size={cell.big ? 20 : 16} aria-hidden />
        <span className="xw-base" aria-hidden>
          <span className="xw-name">{d.name}</span>
          <span className="xw-sub">
            {dailyTileSub(d, cell.big)
              .split(" · ")
              .map((part, i) => (
                <span className="xw-part" key={part}>
                  {i > 0 && <span className="xw-dot"> · </span>}
                  {part}
                </span>
              ))}
          </span>
        </span>
      </button>
    );
  }
  if (item.kind === "plan") {
    const p = item.plan;
    const sub = planTileSub(p);
    return (
      <button
        ref={ref}
        type="button"
        className="xw-tile"
        data-kind="plan"
        data-big={cell.big}
        data-match={!!p.match}
        style={style}
        aria-label={`${p.name}, ${planSpoken(p)}`}
        onClick={() => onOpen(item.key)}
      >
        <span className="absolute inset-0" style={heroStyle}>
          <PlanArt plan={p} size={cell.big ? "m" : "s"} load={near} high={onScreen} />
        </span>
        <span className="xw-fade" aria-hidden />
        <Layers className="xw-stack" size={cell.big ? 20 : 16} aria-hidden />
        {p.match && (
          <span className="xw-match" aria-hidden>
            Your match
          </span>
        )}
        <span className="xw-label xw-two" aria-hidden>
          <span className="xw-name">{p.name}</span>
          <span className="xw-sub">{sub}</span>
        </span>
      </button>
    );
  }
  if (item.kind === "workout") {
    const w = item.workout;
    const by = workoutBy(w);
    return (
      <button
        ref={ref}
        type="button"
        className="xw-tile"
        data-kind="workout"
        data-big={cell.big}
        data-cover={!w.drawings.length}
        style={style}
        aria-label={`${w.name}, workout ${by}`}
        onClick={() => onOpen(item.key)}
      >
        <span className="absolute inset-0" style={heroStyle}>
          <WorkoutArt workout={w} load={near} high={onScreen} />
        </span>
        {!w.drawings.length && <span className="xw-fade" aria-hidden />}
        <Layers className="xw-stack" size={cell.big ? 20 : 16} aria-hidden />
        {cell.big ? (
          <span className="xw-label xw-two" aria-hidden>
            <span className="xw-name">{w.name}</span>
            <span className="xw-sub">{by}</span>
          </span>
        ) : (
          <span className="xw-label" aria-hidden>
            {by}
          </span>
        )}
      </button>
    );
  }
  const e = item.ex;
  const muscle = muscleLabel(e.muscles[0] ?? "");
  return (
    <button
      ref={ref}
      type="button"
      className="xw-tile"
      data-kind="exercise"
      data-big={cell.big}
      data-play={playing}
      style={style}
      aria-label={`${e.name}, ${muscle} exercise`}
      onClick={() => onOpen(item.key)}
    >
      <span className="xw-draw" style={heroStyle}>
        {near && <Picture src={e.img} className="" high={onScreen} />}
        {near && moves && <Picture src={e.img2!} className="xw-b" high={false} />}
      </span>
      <span className="xw-label" aria-hidden>
        {cell.big ? e.name : muscle}
      </span>
    </button>
  );
});
