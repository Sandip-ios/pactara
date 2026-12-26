/**
 * "Home is showing": Home's tiles are in and the first photo on the screen has
 * arrived. Work that can wait (usage tracking, warming other tabs' code) starts
 * after this, so it never competes with what the member is looking at.
 *
 *   whenHomeShowing(() => warmOtherTabs());
 *
 * It always fires: a photo that never arrives stops holding it after
 * HOME_SHOWING_LIMIT_MS.
 */
import { useCallback, useEffect, useRef } from "react";

/** How long a slow or missing photo may hold the signal once the tiles are in. */
export const HOME_SHOWING_LIMIT_MS = 8000;
/** Feed photos find out whether they are on the screen just after they are drawn. */
const SETTLE_MS = 150;

let tilesIn = false;
let pending = 0;
let showing = false;
let settleTimer: ReturnType<typeof setTimeout> | null = null;
let limitTimer: ReturnType<typeof setTimeout> | null = null;
const waiters = new Set<() => void>();

function fire() {
  if (showing) return;
  showing = true;
  if (settleTimer) clearTimeout(settleTimer);
  if (limitTimer) clearTimeout(limitTimer);
  settleTimer = limitTimer = null;
  const run = [...waiters];
  waiters.clear();
  for (const fn of run) { try { fn(); } catch { /* one waiter never stops the others */ } }
}
function check() {
  if (showing || !tilesIn) return;
  if (settleTimer) clearTimeout(settleTimer);
  settleTimer = setTimeout(() => { settleTimer = null; if (tilesIn && pending === 0) fire(); }, SETTLE_MS);
}

/** Home calls this once its tiles and the feed's first page are in (or failed). */
export function homeTilesIn(): void {
  if (tilesIn || showing) return;
  tilesIn = true;
  limitTimer = setTimeout(fire, HOME_SHOWING_LIMIT_MS);
  check();
}
/** A photo on the screen started loading; call the returned function when it arrived or failed. */
export function visiblePhotoStarted(): () => void {
  if (showing) return () => {};
  pending += 1;
  let open = true;
  return () => { if (!open) return; open = false; pending = Math.max(0, pending - 1); check(); };
}
export const isHomeShowing = () => showing;

/**
 * Runs `run` once Home is showing (at once when it already is). `limitMs` is
 * for callers that may not be on Home at all: they start anyway after it.
 * Returns a cancel.
 */
export function whenHomeShowing(run: () => void, o: { limitMs?: number } = {}): () => void {
  if (showing) { run(); return () => {}; }
  let timer: ReturnType<typeof setTimeout> | null = null;
  const go = () => { if (timer) clearTimeout(timer); waiters.delete(go); run(); };
  waiters.add(go);
  if (o.limitMs != null) timer = setTimeout(go, o.limitMs);
  return () => { if (timer) clearTimeout(timer); waiters.delete(go); };
}

/** For a feed photo: `active` while it is the photo on the screen; call the result from onLoad and onError. */
export function useVisiblePhotoReport(active: boolean): () => void {
  const settle = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!active) return;
    const done = visiblePhotoStarted();
    settle.current = done;
    return () => { done(); settle.current = null; };
  }, [active]);
  return useCallback(() => settle.current?.(), []);
}

/** Tests only. */
export function resetHomeShowingForTest(): void {
  tilesIn = false; pending = 0; showing = false;
  if (settleTimer) clearTimeout(settleTimer);
  if (limitTimer) clearTimeout(limitTimer);
  settleTimer = limitTimer = null;
  waiters.clear();
}
