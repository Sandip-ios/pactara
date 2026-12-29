/**
 * What a saved exercise's dose means: work for a time ("20 sec") or for
 * repetitions ("10-12"), and how long a workout takes. Pure. One place, so
 * the review screen, the workout page, the cards and the logger agree.
 */
import { estimateMinutes } from "@/lib/workout-builder";
import { circuitWorkoutMinutes, hasCircuit } from "@/lib/workout-circuit";

const MAX_SECONDS = 86_400;
const UNIT = "(s|secs?|seconds?|mins?|minutes?)";
const TIME_DOSE = new RegExp(`^(?:hold |for |about |~)*(\\d+(?:\\.\\d+)?)(?:\\s*(?:-|–|to)\\s*\\d+(?:\\.\\d+)?)?\\s*-?\\s*${UNIT}\\b(?:\\s*(\\d+)\\s*(?:s|secs?|seconds?)\\b)?`, "i");
const CLOCK_DOSE = /^(\d{1,2}):([0-5]\d)(?:\s*min(?:ute)?s?)?$/i;

/** "20 sec", "30s", "1 min", "1:30", "45 seconds each" as seconds (a range starts at its low end); null for repetitions ("10-12", "10 each", "to failure"). */
export function timeDoseSeconds(reps: unknown): number | null {
  if (typeof reps !== "string") return null;
  const text = reps.trim();
  const clock = CLOCK_DOSE.exec(text);
  const m = clock ? null : TIME_DOSE.exec(text);
  if (!clock && !m) return null;
  const n = clock
    ? Number(clock[1]) * 60 + Number(clock[2])
    : Number(m?.[1]) * (/^m/i.test(m?.[2] ?? "") ? 60 : 1) + Number(m?.[3] ?? 0);
  const seconds = Math.round(n);
  return seconds > 0 && seconds <= MAX_SECONDS ? seconds : null;
}

export type DoseItem = { sets: number; reps?: unknown; seconds?: number | null | undefined; restSeconds?: number | null | undefined; circuit?: unknown };

/** Seconds per set when the item is done for time: its written dose, or a time saved with no repetitions beside it. */
export function itemSeconds(item: Pick<DoseItem, "reps" | "seconds">): number | null {
  const written = timeDoseSeconds(item.reps);
  if (written != null) return written;
  const hasReps = typeof item.reps === "number" || (typeof item.reps === "string" && item.reps.trim() !== "");
  return !hasReps && item.seconds && item.seconds > 0 ? item.seconds : null;
}

const EACH_SIDE = /\b(?:each|(?:per|both) (?:side|leg|arm)s?)\b/i;
/** 2 when a dose is done on each side ("45 sec each"), else 1. */
export const doseSides = (reps: unknown): 1 | 2 => (typeof reps === "string" && EACH_SIDE.test(reps) ? 2 : 1);

/**
 * Minutes to show. When every exercise is done for time: the work time plus
 * the rest that is known, after every set but the last, never under 1.
 * Otherwise the usual estimate from the number of sets.
 */
export function workoutMinutes(items: readonly DoseItem[]): number {
  if (hasCircuit(items)) return circuitWorkoutMinutes(items);
  const sets = items.reduce((n, i) => n + Math.max(0, Number(i.sets) || 0), 0);
  if (!sets || items.some((i) => itemSeconds(i) == null)) return estimateMinutes(sets);
  let total = 0;
  let lastRest = 0;
  for (const i of items) {
    if (!(i.sets > 0)) continue;
    lastRest = Math.max(0, i.restSeconds ?? 0);
    total += i.sets * ((itemSeconds(i) ?? 0) * doseSides(i.reps) + lastRest);
  }
  return Math.max(1, Math.round((total - lastRest) / 60));
}
