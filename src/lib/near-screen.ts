/**
 * Feed media loads when it comes near the screen, not all at once.
 *
 * The app's screens scroll inside their own fixed container, and a margin
 * around the window does not reach past that container's edge, so the
 * container itself is the thing to measure against.
 */
import { useEffect, useState, type RefObject } from "react";

/** Photos: about three quarters of a screen above and a screen and a half below, so a normal scroll never meets a blank. */
export const PHOTO_MARGIN = "75% 0px 150% 0px";
/** Videos are heavier: their address is only given half a screen ahead; the poster holds the space until then. */
export const VIDEO_MARGIN = "25% 0px 50% 0px";

/** The container this element scrolls up and down in; null when the page itself scrolls. */
export function scrollRootOf(el: Element): Element | null {
  const marked = el.closest("[data-scroll-root]");
  if (marked) return marked;
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if ((y === "auto" || y === "scroll") && p.scrollHeight > p.clientHeight + 1) return p;
  }
  return null;
}

/** Really on the screen right now (not just near it), sideways too: the second photo of a carousel is not. */
export function isOnScreen(rect: { top: number; bottom: number; left: number; right: number }, view: { width: number; height: number }): boolean {
  return rect.bottom > 0 && rect.top < view.height && rect.right > 0 && rect.left < view.width;
}

export type NearScreen = {
  /** Came near the screen at least once: load it, and keep it loaded. */
  near: boolean;
  /** Was on the screen itself when it came near: load it first. */
  onScreen: boolean;
};

/** How long something must stay near the screen before it loads. */
export const NEAR_DWELL_MS = 120;
/**
 * Faster than this (about two and a half screens a second) is a fling: photos
 * and videos flying past don't start downloading, so the ones the member stops
 * at never wait behind a queue of ones they skipped.
 */
export const FLING_PX_PER_MS = 2;
const FLING_QUIET_MS = 140;
export function isFling(pxPerMs: number, msSinceLastScroll: number): boolean {
  return msSinceLastScroll < FLING_QUIET_MS && pxPerMs > FLING_PX_PER_MS;
}

type Speed = { top: number; at: number; pxPerMs: number };
const speeds = new WeakMap<object, Speed>();
/** Starts watching how fast this container scrolls (once per container). */
function watchSpeed(root: Element | null): () => boolean {
  const target: Element | Window = root ?? window;
  const top = () => (root ? root.scrollTop : window.scrollY);
  let speed = speeds.get(target);
  if (!speed) {
    const made: Speed = { top: top(), at: performance.now(), pxPerMs: 0 };
    speeds.set(target, made);
    target.addEventListener("scroll", () => {
      const now = performance.now();
      const dt = Math.max(1, now - made.at);
      // A pause resets it; otherwise the last few events are averaged.
      const v = Math.abs(top() - made.top) / dt;
      made.pxPerMs = dt > FLING_QUIET_MS ? 0 : made.pxPerMs * 0.5 + v * 0.5;
      made.top = top();
      made.at = now;
    }, { passive: true });
    speed = made;
  }
  const s = speed;
  return () => isFling(s.pxPerMs, performance.now() - s.at);
}

export function useNearScreen(ref: RefObject<Element | null>, margin: string = PHOTO_MARGIN): NearScreen {
  const [state, setState] = useState<NearScreen>({ near: false, onScreen: false });
  useEffect(() => {
    const el = ref.current;
    if (!el || state.near) return;
    if (typeof IntersectionObserver === "undefined") { setState({ near: true, onScreen: true }); return; }
    const root = scrollRootOf(el);
    const flinging = watchSpeed(root);
    let first = true;
    let inside = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = () => {
      io.disconnect();
      setState({ near: true, onScreen: isOnScreen(el.getBoundingClientRect(), { width: window.innerWidth, height: window.innerHeight }) });
    };
    const tick = () => {
      timer = null;
      if (!inside) return;
      if (flinging()) timer = setTimeout(tick, NEAR_DWELL_MS);
      else load();
    };
    const io = new IntersectionObserver(
      (entries) => {
        inside = entries.some((e) => e.isIntersecting);
        const initial = first;
        first = false;
        if (!inside) { if (timer) clearTimeout(timer); timer = null; return; }
        // Already near when it was drawn, and nothing is flying past: load at once.
        if (initial && !flinging()) load();
        else timer ??= setTimeout(tick, NEAR_DWELL_MS);
      },
      { root, rootMargin: margin },
    );
    io.observe(el);
    return () => { io.disconnect(); if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ref, margin, state.near]);
  return state;
}

/** The last carousel photo to load: the first one, then the next once it is in, then always one ahead of the photo shown. */
export function carouselLoadUpTo(index: number, firstIn: boolean): number {
  return index === 0 && !firstIn ? 0 : index + 1;
}
