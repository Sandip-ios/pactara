/**
 * The check-in filter picker (new version only): the row's geometry and the
 * show-once rules for the intro sheet, the word tip and the reminder. Pure;
 * "seen" lives on this phone in localStorage (with an in-memory copy), under keys only this intro uses.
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

/**
 * Keys for THIS intro. No earlier build wrote them: the first filter builds used
 * "pactara:day-filter-hint" and "pactara:filters-{intro-seen,word-tip-seen,tried,visits}", which could
 * already be set on a phone before the member ever saw the sheet. A new intro gets a new prefix.
 */
export const FILTER_INTRO_KEY = "pactara:filters2:intro-answered";
export const FILTER_WORD_TIP_KEY = "pactara:filters2:word-tip-used";
export const FILTER_TRIED_KEY = "pactara:filters2:tried";
export const FILTER_REMINDER_KEY = "pactara:filters2:reminder-shown";
export const RETIRED_FILTER_KEYS = [
  "pactara:day-filter-hint", "pactara:filters-intro-seen", "pactara:filters-word-tip-seen", "pactara:filters-tried", "pactara:filters-visits",
] as const;
/** The reminder shows on this many visits. */
export const REMINDER_VISITS = 3;
/** A sheet that closes sooner than this after opening was not read: it comes back instead of counting as seen. */
export const INTRO_MIN_MS = 800;

export type FilterTips = {
  /** The member answered the intro sheet (a button, or closing it after it was on screen). */
  introSeen: boolean;
  wordTipSeen: boolean;
  /** A filter other than None has landed at least once. */
  tried: boolean;
  /** Visits on which the reminder was actually shown, before this one. */
  reminderShows: number;
};

export type TipStore = Pick<Storage, "getItem" | "setItem">;

/**
 * Storage that still remembers for as long as the app stays open when the phone's own storage is
 * missing, blocked or silently drops writes: everything written is also kept in `memory`.
 */
export function createTipStore(storage: () => TipStore | null | undefined, memory = new Map<string, string>()): TipStore {
  const real = () => { try { return storage() ?? null; } catch { return null; } };
  return {
    getItem(key) {
      const kept = memory.get(key);
      if (kept !== undefined) return kept;
      try { return real()?.getItem(key) ?? null; } catch { return null; }
    },
    setItem(key, value) {
      memory.set(key, value);
      try { real()?.setItem(key, value); } catch { /* private mode: kept in memory for this session */ }
    },
  };
}

function read(store: TipStore | null, key: string): string | null {
  try { return store?.getItem(key) ?? null; } catch { return null; }
}
function write(store: TipStore | null, key: string, value: string) {
  try { store?.setItem(key, value); } catch { /* private mode */ }
}

/** What this phone has seen. Reading changes nothing, so opening the screen twice never uses anything up. */
export function readFilterTips(store: TipStore | null): FilterTips {
  return {
    introSeen: read(store, FILTER_INTRO_KEY) === "1",
    wordTipSeen: read(store, FILTER_WORD_TIP_KEY) === "1",
    tried: read(store, FILTER_TRIED_KEY) === "1",
    reminderShows: Math.max(0, Math.floor(Number(read(store, FILTER_REMINDER_KEY) ?? "0")) || 0),
  };
}

export function markFilterTip(store: TipStore | null, key: typeof FILTER_INTRO_KEY | typeof FILTER_WORD_TIP_KEY | typeof FILTER_TRIED_KEY) {
  write(store, key, "1");
}

/** Counts one visit on which the reminder was really on screen. */
export function countReminderShown(store: TipStore | null): number {
  const shows = readFilterTips(store).reminderShows + 1;
  write(store, FILTER_REMINDER_KEY, String(shows));
  return shows;
}

/** The intro sheet: every visit until the member has answered it. */
export function showFilterIntro(tips: Pick<FilterTips, "introSeen">): boolean {
  return !tips.introSeen;
}

/**
 * What closing the intro sheet means. A button always answers it. Being closed any other way
 * (a stray touch, the phone) only counts once the sheet was on screen long enough to read;
 * sooner than that it opens again, and it is not marked as seen.
 */
export function introClosed(how: "button" | "dismiss", openMs: number): "seen" | "reopen" {
  return how === "button" || openMs >= INTRO_MIN_MS ? "seen" : "reopen";
}

/** Only interacting with a visible word tip acknowledges it; leaving the screen does not. */
export function acknowledgeWordTip(store: TipStore | null, showing: boolean, action: "word" | "filter" | "next" | "back"): boolean {
  if (!showing || (action !== "word" && action !== "filter")) return false;
  markFilterTip(store, FILTER_WORD_TIP_KEY);
  return true;
}

/** The word tip: until acknowledged, when a filter (not None) lands, never under the intro sheet. */
export function showWordTip(input: { seen: boolean; look: DayLook; introOpen: boolean }): boolean {
  return !input.seen && !input.introOpen && input.look !== "none";
}

/** The reminder: on None, after the intro was answered, on the first 3 visits it shows on, until a filter is tried. */
export function showFilterReminder(input: { introSeen: boolean; introOpen: boolean; tried: boolean; reminderShows: number; look: DayLook }): boolean {
  return input.introSeen && !input.introOpen && !input.tried && input.look === "none" && input.reminderShows < REMINDER_VISITS;
}
