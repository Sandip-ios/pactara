import { useEffect, useRef, useState } from "react";
import { anyOverlayOnScreen } from "@/lib/app-overlays";

/** Scrolling down this far (from the highest point since the bar came back) hides the bar. */
export const HIDE_AFTER_DOWN = 8;
/** Scrolling up this far (from the lowest point since the bar hid) brings it back. */
export const SHOW_AFTER_UP = 4;
/** The bar never hides this close to the top of the page. */
export const NEAR_TOP = 40;

export type HideOnScrollState = { hidden: boolean; anchor: number };
export type ScrollSample = {
  /** Scroll position of the page. */
  y: number;
  /** How far the page can scroll (scrollHeight - clientHeight). */
  max: number;
  /** A sheet, dialog or the keyboard is up. */
  forceShow?: boolean;
};

export const SHOWN_AT_TOP: HideOnScrollState = { hidden: false, anchor: 0 };

/**
 * Direction and threshold rule for a bar that hides on scroll. `anchor` follows the
 * scroll while it keeps going the same way, so a reversal is measured from the
 * furthest point reached, not from the last event.
 */
export function nextHideOnScroll(prev: HideOnScrollState, sample: ScrollSample): HideOnScrollState {
  const max = Math.max(0, sample.max);
  // Rubber-band overscroll must not read as a direction change.
  const y = Math.min(max, Math.max(0, sample.y));
  if (sample.forceShow || max <= 0 || y < NEAR_TOP) return { hidden: false, anchor: y };
  if (prev.hidden) {
    const anchor = Math.max(prev.anchor, y);
    return anchor - y > SHOW_AFTER_UP ? { hidden: false, anchor: y } : { hidden: true, anchor };
  }
  const anchor = Math.min(prev.anchor, y);
  return y - anchor > HIDE_AFTER_DOWN ? { hidden: true, anchor: y } : { hidden: false, anchor };
}

function keyboardUp(): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement || el.isContentEditable) return true;
  return el instanceof HTMLInputElement && !["checkbox", "radio", "button", "submit", "range", "file"].includes(el.type);
}

/** The page's own scroller: the window, or the screen's `data-scroll-root` container. */
function pageScroller(target: EventTarget | null): { key: object; y: number; max: number } | null {
  if (target === document || target === document.documentElement || target === document.body) {
    const el = document.scrollingElement ?? document.documentElement;
    return { key: document, y: window.scrollY, max: el.scrollHeight - window.innerHeight };
  }
  if (target instanceof HTMLElement && target.hasAttribute("data-scroll-root")) {
    return { key: target, y: target.scrollTop, max: target.scrollHeight - target.clientHeight };
  }
  return null;
}

/**
 * True while a floating bar should be out of the way: the member scrolled the page
 * down. Any scroll up, the top of the page, a new screen (`resetKey`), an open sheet
 * or the keyboard shows it again.
 */
export function useHideOnScroll(resetKey: unknown): boolean {
  const [hidden, setHidden] = useState(false);
  const state = useRef<HideOnScrollState>(SHOWN_AT_TOP);
  const scroller = useRef<object | null>(null);

  // New screen: start shown, measured from wherever that screen sits.
  useEffect(() => {
    scroller.current = null;
    state.current = SHOWN_AT_TOP;
    setHidden(false);
  }, [resetKey]);

  useEffect(() => {
    let frame = 0;
    let pending: EventTarget | null = null;
    const show = () => {
      scroller.current = null;
      state.current = { hidden: false, anchor: state.current.anchor };
      setHidden(false);
    };
    const apply = () => {
      frame = 0;
      const page = pageScroller(pending);
      if (!page) return;
      // A different scroller (new screen, new tab body): measure from its position.
      if (scroller.current !== page.key) {
        scroller.current = page.key;
        state.current = { hidden: false, anchor: page.y };
      }
      state.current = nextHideOnScroll(state.current, { y: page.y, max: page.max, forceShow: keyboardUp() || anyOverlayOnScreen() });
      setHidden(state.current.hidden);
    };
    const onScroll = (event: Event) => {
      if (!pageScroller(event.target)) return;
      pending = event.target;
      if (!frame) frame = requestAnimationFrame(apply);
    };
    const onFocus = () => { if (keyboardUp()) show(); };
    // Sheets and dialogs are added to the page body when they open.
    const overlays = new MutationObserver(() => { if (state.current.hidden && anyOverlayOnScreen()) show(); });
    overlays.observe(document.body, { childList: true });
    // Scroll events don't bubble, so catch every scroller from the top in the capture phase.
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    document.addEventListener("focusin", onFocus);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      overlays.disconnect();
      document.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("focusin", onFocus);
    };
  }, []);

  return hidden;
}
