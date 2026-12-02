/** Workout Match: today's deck, kept on the device per member and local day. Pure helpers plus storage. */
import type { FocusKey, MatchMinutes, MatchWorkout } from "@/lib/workout-match";

export type Decision = { signature: string; action: "match" | "skip" };
export type DeckState = {
  day: string;
  focus: FocusKey[];
  minutes: MatchMinutes;
  workouts: MatchWorkout[];
  reason: string | null;
  /** Index of the card on top. */
  pos: number;
  decisions: Decision[];
};

export function swipe(s: DeckState, action: Decision["action"]): DeckState {
  const top = s.workouts[s.pos];
  if (!top) return s;
  return { ...s, pos: s.pos + 1, decisions: [...s.decisions, { signature: top.signature, action }] };
}
export function undo(s: DeckState): DeckState {
  if (!s.decisions.length || s.pos === 0) return s;
  return { ...s, pos: s.pos - 1, decisions: s.decisions.slice(0, -1) };
}
const bySig = (s: DeckState, action: Decision["action"]) =>
  s.decisions.filter((d) => d.action === action).map((d) => s.workouts.find((w) => w.signature === d.signature)).filter((w): w is MatchWorkout => !!w);
export const matchesOf = (s: DeckState) => bySig(s, "match");
export const skippedOf = (s: DeckState) => bySig(s, "skip");
/** "See skipped workouts again": the skipped cards become the deck, matches stay remembered. */
export function replaySkipped(s: DeckState): DeckState {
  const skipped = skippedOf(s);
  const matched = matchesOf(s);
  return { ...s, workouts: [...matched, ...skipped], pos: matched.length, decisions: matched.map((w) => ({ signature: w.signature, action: "match" as const })) };
}
export const atEnd = (s: DeckState) => s.pos >= s.workouts.length;

const key = (userId: string, day: string) => `match-deck:${userId}:${day}`;
export function loadDeck(userId: string, day: string): DeckState | null {
  try {
    const raw = localStorage.getItem(key(userId, day));
    if (!raw) return null;
    const s = JSON.parse(raw) as DeckState;
    return s && s.day === day && Array.isArray(s.workouts) ? s : null;
  } catch {
    return null;
  }
}
export function saveDeck(userId: string, s: DeckState) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(`match-deck:${userId}:`) && k !== key(userId, s.day)) localStorage.removeItem(k);
    }
    localStorage.setItem(key(userId, s.day), JSON.stringify(s));
  } catch {
    // Storage full or blocked: the deck just won't resume.
  }
}
export function clearDeck(userId: string, day: string) {
  try {
    localStorage.removeItem(key(userId, day));
  } catch {
    /* ignore */
  }
}

/** Swap in → workout page: which row to highlight, set just before going back. */
const SWAP_KEY = "match-swap-highlight";
export function markSwapped(workoutId: string, exerciseId: string) {
  try {
    sessionStorage.setItem(SWAP_KEY, JSON.stringify({ workoutId, exerciseId, at: Date.now() }));
  } catch {
    /* ignore */
  }
}
export function takeSwapped(workoutId: string): string | null {
  try {
    const raw = sessionStorage.getItem(SWAP_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as { workoutId: string; exerciseId: string; at: number };
    if (v.workoutId !== workoutId || Date.now() - v.at > 15_000) return null;
    sessionStorage.removeItem(SWAP_KEY);
    return v.exerciseId;
  } catch {
    return null;
  }
}
