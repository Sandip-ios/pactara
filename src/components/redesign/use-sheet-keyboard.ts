import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { foodSearchViewport } from "@/lib/food-search-viewport";
import { pageScrolledAway } from "./use-crew-chat-viewport";

/** Smaller differences are browser bars or an accessory row, not the keyboard. */
const KEYBOARD_MIN = 150;
const FIELD_GAP = 8;

/**
 * Where a bottom sheet sits while the keyboard is up. `bottom` is measured from the layout
 * viewport, so a visual viewport iOS has panned (offsetTop) is not counted a second time.
 */
export function sheetKeyboardLayout(layoutHeight: number, visible?: { height: number; offsetTop: number }) {
  const { inset } = foodSearchViewport(layoutHeight, visible);
  // Judge by the keyboard's own height: after a page pan the remaining inset can be small.
  const keyboardOpen = !!visible && layoutHeight - visible.height > KEYBOARD_MIN;
  return { keyboardOpen, bottom: keyboardOpen ? inset : 0, visibleHeight: keyboardOpen ? layoutHeight - inset - Math.max(0, visible?.offsetTop ?? 0) : layoutHeight };
}

/**
 * Scroll position inside the sheet for the focused field. When the field and everything
 * after it (the Done button) fit, show the end; otherwise move as little as possible.
 */
export function sheetScrollForField(s: { scrollTop: number; clientHeight: number; scrollHeight: number; fieldTop: number; fieldBottom: number }) {
  const max = Math.max(0, s.scrollHeight - s.clientHeight);
  const clamp = (value: number) => Math.min(max, Math.max(0, value));
  if (s.scrollHeight - s.fieldTop + FIELD_GAP <= s.clientHeight) return max;
  if (s.fieldTop - FIELD_GAP < s.scrollTop) return clamp(s.fieldTop - FIELD_GAP);
  if (s.fieldBottom + FIELD_GAP > s.scrollTop + s.clientHeight) return clamp(s.fieldBottom + FIELD_GAP - s.clientHeight);
  return clamp(s.scrollTop);
}

const TEXT_TYPES = new Set(["text", "search", "email", "number", "password", "tel", "url", ""]);
/** Fields that bring up the keyboard. */
export function isTextField(el: Element | null): el is HTMLElement {
  if (!el) return false;
  if (el instanceof HTMLTextAreaElement) return !el.disabled && !el.readOnly;
  if (el instanceof HTMLInputElement) return !el.disabled && !el.readOnly && TEXT_TYPES.has((el.getAttribute("type") ?? "").toLowerCase());
  return el instanceof HTMLElement && el.isContentEditable;
}

function scrollerOf(field: HTMLElement, sheet: HTMLElement) {
  for (let el: HTMLElement | null = field.parentElement; el; el = el === sheet ? null : el.parentElement) {
    const overflow = getComputedStyle(el).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && el.scrollHeight > el.clientHeight) return el;
  }
  return null;
}

/**
 * NewSheet's keyboard behavior, replacing Vaul's repositionInputs. Vaul lifts the sheet by the
 * keyboard height while iOS WKWebView has already panned the page to reveal the field, so the
 * sheet moved twice and left the screen. Here the page pan is undone, the sheet sits on the
 * keyboard, shrinks to the visible area and scrolls inside itself.
 */
export function useSheetKeyboard(active: boolean) {
  const [sheet, setSheet] = useState<HTMLElement | null>(null);
  const [layout, setLayout] = useState(() => sheetKeyboardLayout(0));
  const ref = useCallback((node: HTMLElement | null) => setSheet(node), []);

  useEffect(() => {
    if (!active || !sheet) return;
    const vv = window.visualViewport;
    const update = () => {
      const se = document.scrollingElement;
      const typing = isTextField(document.activeElement) && sheet.contains(document.activeElement);
      // Undo the page pan iOS did to reveal the field; the sheet moves instead.
      if (typing && pageScrolledAway(vv?.offsetTop ?? 0, window.scrollY, se?.scrollTop ?? 0)) {
        window.scrollTo(0, 0);
        if (se) se.scrollTop = 0;
      }
      const next = sheetKeyboardLayout(window.innerHeight, vv ? { height: vv.height, offsetTop: vv.offsetTop } : undefined);
      setLayout((prev) => (prev.keyboardOpen === next.keyboardOpen && prev.bottom === next.bottom && prev.visibleHeight === next.visibleHeight ? prev : next));
    };
    // First touch focuses without iOS's own reveal-scroll, so nothing behind the sheet moves.
    const onTouch = (e: TouchEvent) => {
      const target = e.target instanceof Element ? e.target.closest("input, textarea, [contenteditable]") : null;
      if (!isTextField(target) || document.activeElement === target) return;
      e.preventDefault();
      target.focus({ preventScroll: true });
    };
    update();
    sheet.addEventListener("touchstart", onTouch, { passive: false });
    vv?.addEventListener("resize", update);
    vv?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      sheet.removeEventListener("touchstart", onTouch);
      vv?.removeEventListener("resize", update);
      vv?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      setLayout(sheetKeyboardLayout(0));
    };
  }, [active, sheet]);

  // Keep the focused field (and the Done button when it fits) in view inside the sheet.
  useLayoutEffect(() => {
    if (!sheet || !layout.keyboardOpen) return;
    const reveal = () => {
      const field = document.activeElement;
      if (!isTextField(field) || !sheet.contains(field)) return;
      const scroller = scrollerOf(field, sheet);
      if (!scroller) return;
      const box = scroller.getBoundingClientRect();
      const rect = field.getBoundingClientRect();
      const fieldTop = rect.top - box.top + scroller.scrollTop;
      // Vaul's ::after filler inflates scrollHeight; measure to the end of the real content.
      const last = scroller.lastElementChild;
      const contentEnd = last ? last.getBoundingClientRect().bottom - box.top + scroller.scrollTop + (parseFloat(getComputedStyle(scroller).paddingBottom) || 0) : scroller.scrollHeight;
      scroller.scrollTop = sheetScrollForField({ scrollTop: scroller.scrollTop, clientHeight: scroller.clientHeight, scrollHeight: Math.min(scroller.scrollHeight, contentEnd), fieldTop, fieldBottom: fieldTop + rect.height });
    };
    reveal();
    sheet.addEventListener("focusin", reveal);
    return () => sheet.removeEventListener("focusin", reveal);
  }, [sheet, layout]);

  return { ref, layout };
}
