/**
 * The check-in filter picker (new version only): the row's geometry and the
 * show-once rules for the intro sheet, the word tip and the reminder. Pure;
 * "seen" lives on this phone in localStorage, read and written defensively.
 */
import type { DayLook } from "@/lib/day-filter";

// ---------- The row ----------

export const ROW_BIG = 76;
export const ROW_SMALL = 48;
/** Center of the selected circle to the center of the one next to it. */
export const ROW_NEAR = 72;
/** Center to center between the small circles. */
export const ROW_STEP = 58;
/** Finger travel that moves the row by one filter. */
export const ROW_DRAG_STEP = 64;

/** Where a circle's center sits, in px from the middle, `d` filters away from the selected one (may be fractional mid-swipe). */
export function rowOffset(d: number): number {
  const a = Math.abs(d);
  const x = a <= 1 ? a * ROW_NEAR : ROW_NEAR + (a - 1) * ROW_STEP;
  return d < 0 ? -x : x;
}

/** 1 for the selected circle, 0 from one filter away. */
export function rowFocus(d: number): number {
  return Math.max(0, 1 - Math.abs(d));
}

export function rowSize(d: number): number {
  return ROW_SMALL + (ROW_BIG - ROW_SMALL) * rowFocus(d);
}

/** The row position while a finger drags it `dx` px from filter `from`. */
export function rowDrag(from: number, dx: number, count: number): number {
  return Math.min(Math.max(0, count - 1), Math.max(0, from - dx / ROW_DRAG_STEP));
}

/** Where a released row lands: the nearest filter, one further on a quick flick. */
export function rowTarget(input: { position: number; velocity: number; count: number }): number {
  const { position, velocity, count } = input;
  const nearest = Math.round(position);
  const flick = Math.abs(velocity) >= 0.5;
  // A flick left (negative velocity) moves on to the next filter.
  const wanted = flick ? (velocity < 0 ? Math.max(nearest, Math.floor(position) + 1) : Math.min(nearest, Math.ceil(position) - 1)) : nearest;
  return Math.min(Math.max(0, count - 1), Math.max(0, wanted));
}

/** "BACK DAY" -> "Back Day" (the chip on the intro sheet). */
export function titleWord(word: string): string {
  return word.trim().toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase());
}

// ---------- Show once ----------

export const FILTER_INTRO_KEY = "pactara:filters-intro-seen";
export const FILTER_WORD_TIP_KEY = "pactara:filters-word-tip-seen";
export const FILTER_TRIED_KEY = "pactara:filters-tried";
export const FILTER_VISITS_KEY = "pactara:filters-visits";
export const REMINDER_VISITS = 3;

export type FilterTips = {
  introSeen: boolean;
  wordTipSeen: boolean;
  /** A filter other than None has landed at least once. */
  tried: boolean;
  /** Visits to the review step before a filter was tried; this visit included. */
  visits: number;
};

type Store = Pick<Storage, "getItem" | "setItem">;

function read(store: Store | null, key: string): string | null {
  try { return store?.getItem(key) ?? null; } catch { return null; }
}
function write(store: Store | null, key: string, value: string) {
  try { store?.setItem(key, value); } catch { /* private mode */ }
}

/** Reads what this phone has seen and counts this visit (visits stop counting once a filter was tried). */
export function beginFilterVisit(store: Store | null): FilterTips {
  const tried = read(store, FILTER_TRIED_KEY) === "1";
  const before = Math.max(0, Math.floor(Number(read(store, FILTER_VISITS_KEY) ?? "0")) || 0);
  const visits = tried ? before : before + 1;
  if (!tried) write(store, FILTER_VISITS_KEY, String(visits));
  return {
    introSeen: read(store, FILTER_INTRO_KEY) === "1",
    wordTipSeen: read(store, FILTER_WORD_TIP_KEY) === "1",
    tried,
    visits,
  };
}

export function markFilterTip(store: Store | null, key: typeof FILTER_INTRO_KEY | typeof FILTER_WORD_TIP_KEY | typeof FILTER_TRIED_KEY) {
  write(store, key, "1");
}

/** The intro sheet: once, the first time the review step opens. */
export function showFilterIntro(tips: Pick<FilterTips, "introSeen">): boolean {
  return !tips.introSeen;
}

/** Only interacting with a visible word tip acknowledges it; leaving the screen does not. */
export function acknowledgeWordTip(store: Store | null, showing: boolean, action: "word" | "filter" | "next" | "back"): boolean {
  if (!showing || (action !== "word" && action !== "filter")) return false;
  markFilterTip(store, FILTER_WORD_TIP_KEY);
  return true;
}

/** The word tip: until acknowledged, when a filter (not None) lands, never under the intro sheet. */
export function showWordTip(input: { seen: boolean; look: DayLook; introOpen: boolean }): boolean {
  return !input.seen && !input.introOpen && input.look !== "none";
}

/** The reminder: on None, after the intro was closed, for the first 3 visits, until a filter is tried. */
export function showFilterReminder(input: { introSeen: boolean; introOpen: boolean; tried: boolean; visits: number; look: DayLook }): boolean {
  return input.introSeen && !input.introOpen && !input.tried && input.look === "none" && input.visits <= REMINDER_VISITS;
}
