/**
 * The Day look chosen for the check-in being made, kept in memory so going
 * back from the post screen reopens the review step on the same look, word and
 * color, drawn again from the untouched clip.
 */
import type { DayLook } from "@/lib/day-filter";

export type DayChoice = { look: DayLook; word: string; color: string; colorChosen: boolean };
type Session = { original: Blob; baked: Blob | null; choice: DayChoice | null };

let session: Session | null = null;

/** The session for this clip: reused when the clip is the original or its filtered copy, else a fresh one. */
export function dayFilterSession(current: Blob): Session {
  if (session && (session.original === current || session.baked === current)) return session;
  session = { original: current, baked: null, choice: null };
  return session;
}

export function saveDayChoice(choice: DayChoice, baked: Blob | null) {
  if (!session) return;
  session.choice = choice;
  session.baked = baked;
}

export function clearDayFilterSession() {
  session = null;
}
