import { memo, useEffect, useRef, useState } from "react";
import { useNearScreen } from "@/lib/near-screen";
import { explorePhotoUrl } from "@/lib/explore/explore-photos";
import { mealTileLabel } from "@/lib/explore/explore-meals";
import { muscleLabel, type Cell, type WallItem } from "@/lib/explore/explore-wall";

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

function Picture({ src, className, high }: { src: string; className: string; high: boolean }) {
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
    />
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
  const ref = useRef<HTMLButtonElement>(null);
  const { near: close, onScreen } = useNearScreen(ref, TILE_MARGIN);
  const near = useTurn(close, onScreen);
  const moves = item.kind === "exercise" && cell.big && !!item.ex.img2;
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
