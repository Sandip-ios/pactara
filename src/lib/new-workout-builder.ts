/**
 * Workout builder (new version): pure rules for the equipment prefill, the
 * live minutes, reps wording, the dirty check and the save payload.
 * Time comes from workout-builder.ts so it matches the workout page.
 */
import { clampSets, moveItem } from "@/lib/workout-builder";
import { itemSeconds, timeDoseSeconds, workoutMinutes } from "@/lib/workout-dose";
import { cleanCircuits, roundDose, type Circuit } from "@/lib/workout-circuit";
import { TIP_MAX } from "@/lib/new-workout-view";

export type WorkoutEquipment = "gym" | "dumbbells" | "home";
export const EQUIPMENT_OPTIONS: { key: WorkoutEquipment; label: string }[] = [
  { key: "gym", label: "Gym" },
  { key: "dumbbells", label: "Dumbbells" },
  { key: "home", label: "Home" },
];

export type BuilderItem = {
  key: string;
  exerciseId: string;
  sets: number;
  /** "8", "8-12", "10 each"; empty when not set. */
  reps: string;
  tip: string;
  /** Rest after a set, kept as it was; inside a circuit the rest before the next exercise (none when left out). */
  restSeconds?: number;
  seconds?: number;
  /** The circuit it is part of; `sets` is then its number of rounds. */
  circuit?: Circuit;
};

export type BuilderState = { workoutId: string | null; name: string; equipment: WorkoutEquipment | null; items: BuilderItem[] };

/**
 * Equipment from the exercises: anything needing a barbell, cable or
 * machine is Gym; else dumbbells or kettlebells are Dumbbells; bodyweight
 * and bands only is Home. Null with no exercises.
 */
export function equipmentFromExercises(equipments: readonly string[]): WorkoutEquipment | null {
  if (!equipments.length) return null;
  if (equipments.some((e) => e === "barbell" || e === "cable" || e === "machine")) return "gym";
  if (equipments.some((e) => e === "dumbbell" || e === "kettlebell")) return "dumbbells";
  return "home";
}

/** "EXERCISES · 45 MIN" minutes, from the builder's estimate. */
export function builderMinutes(items: readonly (Pick<BuilderItem, "sets"> & Partial<Pick<BuilderItem, "reps" | "seconds" | "restSeconds" | "circuit">>)[]): number {
  return workoutMinutes(items);
}

/** Reps as typed: trimmed, single spaces, at most 20 characters. */
export function cleanReps(v: string): string {
  return v.trim().replace(/\s+/g, " ").slice(0, 20);
}

/** Reps stepper: moves the leading number by `delta` (min 1, max 100) and keeps " each" etc. */
export function stepReps(v: string, delta: number): string {
  const m = /^(\d+)(.*)$/.exec(cleanReps(v));
  if (!m) return String(Math.max(1, delta > 0 ? 8 : 1));
  const n = Math.max(1, Math.min(100, Number(m[1]) + delta));
  return `${n}${m[2]}`;
}

/** Toggles the " each" (each side) suffix. */
export function toggleEach(v: string): string {
  const r = cleanReps(v) || "10";
  return / each$/i.test(r) ? r.replace(/ each$/i, "") : `${r} each`;
}

/** Reps done on each side ("10 each"): the builder shows "each side" under the name instead of in the pill. */
export function isEachSide(reps: string): boolean {
  return / each$/i.test(cleanReps(reps));
}

/** Inside a circuit the dose of one round ("15", "10 each", "20 sec"). Otherwise always sets × reps ("4 × 8", "3 × 30s"), without "each"; "N sets" only for old saved items with neither. */
export function pillText(item: Pick<BuilderItem, "sets" | "reps"> & { seconds?: number; circuit?: Circuit }): string {
  if (item.circuit) return roundDose(item) || "Set reps";
  const r = cleanReps(item.reps).replace(/ each$/i, "");
  if (r) return `${item.sets} × ${r}`;
  if (item.seconds && item.seconds > 0) return `${item.sets} × ${item.seconds}s`;
  return `${item.sets} sets`;
}

/** A newly added exercise: 3 × 10 reps, or 3 × 30s for timed moves. */
export function newItemDose(logType: "reps" | "timed" | string): { sets: number; reps: string; seconds?: number } {
  return logType === "timed" ? { sets: 3, reps: "", seconds: 30 } : { sets: 3, reps: "10" };
}

/* ── Reps or time ──────────────────────────────────────────────────── */

/** Time steps: 5 seconds up to a minute, then 15, then whole minutes from 5. */
export function stepTime(seconds: number, delta: 1 | -1): number {
  const size = (s: number) => (s < 60 ? 5 : s < 300 ? 15 : 60);
  const step = size(delta > 0 ? seconds : seconds - 1);
  const next = delta > 0 ? (Math.floor(seconds / step) + 1) * step : (Math.ceil(seconds / step) - 1) * step;
  return Math.max(5, Math.min(3600, next));
}

/** The dose as a time ("30 sec", "45 sec each"). */
export function timeDose(seconds: number, each: boolean): Pick<BuilderItem, "reps" | "seconds"> {
  return { reps: `${seconds} sec${each ? " each" : ""}`, seconds };
}

/** An exercise switched to reps or to time; each side stays. */
export function withDoseKind(item: BuilderItem, kind: "reps" | "time"): BuilderItem {
  const each = isEachSide(item.reps);
  if (kind === "time") return { ...item, ...timeDose(itemSeconds(item) ?? 30, each) };
  const { seconds: _seconds, ...rest } = item;
  return { ...rest, reps: itemSeconds(item) === null && item.reps ? item.reps : each ? "10 each" : "10" };
}

export function cleanTip(v: string): string {
  return v.replace(/\s+/g, " ").trimStart().slice(0, TIP_MAX);
}

/** What saveBuiltWorkout receives. */
export function savePayload(s: BuilderState) {
  return {
    workoutId: s.workoutId,
    name: s.name.trim(),
    equipment: s.equipment,
    exercises: cleanCircuits(s.items.map((i) => {
      const o: { exerciseId: string; sets: number; reps?: string; tip?: string; restSeconds?: number; seconds?: number; circuit?: Circuit } = {
        exerciseId: i.exerciseId,
        sets: i.circuit ? i.circuit.rounds : clampSets(i.sets),
      };
      if (i.circuit) o.circuit = i.circuit;
      const reps = cleanReps(i.reps);
      if (reps) o.reps = reps;
      const tip = i.tip.trim().slice(0, TIP_MAX);
      if (tip) o.tip = tip;
      if (i.restSeconds != null) o.restSeconds = i.restSeconds;
      // An edited "30 sec" carries its new time.
      const seconds = timeDoseSeconds(reps) ?? i.seconds;
      if (seconds != null) o.seconds = seconds;
      return o;
    })),
  };
}

/** Everything that would be saved, as one comparable string. */
export function builderSignature(s: BuilderState): string {
  const p = savePayload(s);
  return JSON.stringify([p.name, p.equipment, p.exercises]);
}

/** Cancel asks first only when something would be lost. */
export function builderDirty(initial: string, s: BuilderState): boolean {
  return builderSignature(s) !== initial;
}

export function canSaveBuilder(s: Pick<BuilderState, "name" | "items">): boolean {
  return s.name.trim().length > 0 && s.items.length > 0;
}

export const reorderItems = moveItem;

