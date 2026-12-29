/**
 * The workout being logged right now. Lives on the device (localStorage) so it
 * survives minimizing, switching screens and app restarts; the sets are saved
 * to the backend once, when the workout is finished.
 */
import { useSyncExternalStore } from "react";
import type { LibraryExercise } from "@/lib/exercise-library";
import type { ExerciseHistory, WorkoutSummary } from "@/lib/lifts.functions";
import type { PlanCheckIn } from "@/lib/plan-checkin";
import { itemSeconds, timeDoseSeconds } from "@/lib/workout-dose";
import {
  markPrs,
  nextQuickPick,
  prefillSets,
  progression,
  repsFromTarget,
  skipsStartScreen,
  type Equipment,
  type LastSession,
  type LogType,
  type SetEntry,
  type Target,
  type WeightUnit,
} from "@/lib/lift-rules";

export type LiveSet = {
  id: string;
  weight: number | null;
  reps: number | null;
  seconds: number | null;
  done: boolean;
  doneAt: string | null;
  pr: boolean;
};

export type LiveExercise = {
  key: string;
  exerciseId: string;
  name: string;
  equipment: Equipment;
  logType: LogType;
  primary: string[];
  imageStart: string | null;
  /** Takes a weight (bodyweight moves can still add one by typing it in). */
  loadable: boolean;
  /** Timed moves of 5 minutes or more are logged in minutes. */
  minutes: boolean;
  restSeconds: number;
  notes: string;
  tip: string | null;
  /** The workout author's own tip for this exercise (new-version logger shows it). */
  authorTip?: string | null;
  /** The saved workout item's reps goal ("5", "8-12"); the new-version logger builds its hint from it. */
  repsGoal?: string | null;
  target: Target | null;
  last: LastSession | null;
  /** Heaviest set before today, for live personal bests. */
  best: SetEntry | null;
  sets: LiveSet[];
  /**
   * A generated workout's warm-up move: ticked in the logger, never an exercise.
   * It has no part in the set counts, the Finish question, volume or personal
   * bests, and it is not saved with the workout. Absent on anything else,
   * including a workout that was already running before warm-ups were marked.
   */
  warmup?: boolean;
};

export type ActiveWorkout = {
  v: 1;
  id: string;
  sessionId: string | null;
  title: string;
  workoutId: string | null;
  groupId: string | null;
  startedAt: number;
  unit: WeightUnit;
  plan: PlanCheckIn | null;
  /** Started from the app as that day's split workout: finishing it moves the split on, on a rest day too. */
  splitPart?: string | null;
  /** Where it came from, for the new logger header ("Maya", "your plan"); null for your own. */
  from?: string | null;
  /** Plan moves with no library match: shown, not logged. */
  untracked: { name: string; dose: string }[];
  exercises: LiveExercise[];
  focusKey: string | null;
  rest: { endsAt: number; total: number; label: string; exKey: string } | null;
};

const KEY = "pactara:active-workout";
const listeners = new Set<() => void>();
let cache: ActiveWorkout | null | undefined;

function read(): ActiveWorkout | null {
  if (cache !== undefined) return cache;
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(KEY) : null;
    const v = raw ? (JSON.parse(raw) as ActiveWorkout) : null;
    // A workout left open for more than 12 hours was abandoned.
    cache = v && v.v === 1 && Date.now() - v.startedAt < 12 * 3600_000 ? v : null;
  } catch {
    cache = null;
  }
  return cache;
}

function write(v: ActiveWorkout | null) {
  cache = v;
  try {
    if (v) localStorage.setItem(KEY, JSON.stringify(v));
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
  for (const l of listeners) l();
  // The iPhone widget shows the running workout (no-op without the widget bridge).
  if (typeof window !== "undefined") void import("./widget-bridge").then((m) => m.syncRunningWorkout(v)).catch(() => undefined);
}

export const getActiveWorkout = read;
export const setActiveWorkout = write;

export function updateActiveWorkout(fn: (w: ActiveWorkout) => ActiveWorkout) {
  const cur = read();
  if (cur) write(fn(cur));
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = undefined;
      l();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useActiveWorkout(): ActiveWorkout | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

export const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const liveSet = (s: SetEntry): LiveSet => ({
  id: uid(),
  weight: s.weight,
  reps: s.reps,
  seconds: s.seconds,
  done: false,
  doneAt: null,
  pr: false,
});

/** A logger card for one exercise, prefilled from its last session. */
export function buildLiveExercise(
  ex: LibraryExercise,
  hist: ExerciseHistory | undefined,
  opts: { unit: WeightUnit; target?: Target | null; isPlan?: boolean; count?: number; restSeconds?: number },
): LiveExercise {
  const target = opts.target ?? null;
  const logType: LogType = target?.seconds != null ? "timed" : target?.repsLo != null ? "reps" : ex.logType;
  const loadable = ex.equipment !== "bodyweight" && ex.equipment !== "band";
  // An exercise done both ways compares time with time and reps with reps.
  const last = (logType === "timed" ? hist?.lastTimed : hist?.lastReps) ?? hist?.last ?? null;
  const prog = progression({ last, target, unit: opts.unit, logType, loadable });
  const sets = prefillSets({ last, target, unit: opts.unit, logType, loadable, isPlan: !!opts.isPlan, count: opts.count });
  const minutes = logType === "timed" && (ex.category === "cardio" || (target?.seconds ?? 0) >= 300);
  return {
    key: uid(),
    exerciseId: ex.id,
    name: ex.name,
    equipment: ex.equipment,
    logType,
    primary: ex.primary,
    imageStart: ex.imageStart,
    loadable,
    minutes,
    restSeconds: opts.restSeconds ?? (logType === "timed" ? 60 : 90),
    notes: "",
    tip: prog.tip,
    target,
    last,
    best: hist?.best ?? null,
    sets: sets.map(liveSet),
  };
}

type WorkoutItem = { exerciseId: string; sets: number; restSeconds?: number; seconds?: number; reps?: string; tip?: string };

/**
 * One exercise of a saved workout in the logger. A time dose is a timed set
 * for this workout only: the exercise keeps its own type, so its history and
 * personal bests stay in reps.
 */
export function liveFromItem(ex: LibraryExercise, hist: ExerciseHistory | undefined, it: WorkoutItem, unit: WeightUnit): LiveExercise {
  // A timed move copied from a crewmate keeps their time as the target.
  const seconds = itemSeconds(it) ?? (it.seconds && ex.logType === "timed" ? it.seconds : null);
  const target = seconds ? { sets: it.sets, repsLo: null, repsHi: null, seconds } : null;
  let live = buildLiveExercise(ex, hist, { unit, count: it.sets, restSeconds: it.restSeconds, target });
  // The written dose wins over last time's numbers: the time as given, or the reps target from the builder (new version).
  const written = timeDoseSeconds(it.reps);
  const reps = live.logType === "reps" ? repsFromTarget(it.reps) : null;
  if (written != null) live = { ...live, sets: live.sets.map((s) => ({ ...s, seconds: written })) };
  else if (reps != null) live = { ...live, sets: live.sets.map((s) => ({ ...s, reps })), ...(it.reps ? { repsGoal: it.reps } : {}) };
  return it.tip ? { ...live, authorTip: it.tip } : live;
}

/** Every exercise of a saved workout in order, or null when the library lacks one: a workout never starts short. */
export function liveExercises(
  items: readonly WorkoutItem[],
  lib: ReadonlyMap<string, LibraryExercise>,
  hist: { unit: WeightUnit; byExercise: Record<string, ExerciseHistory> },
  warmupCount = 0,
): LiveExercise[] | null {
  const out: LiveExercise[] = [];
  for (const [index, it] of items.entries()) {
    const ex = lib.get(it.exerciseId);
    if (!ex) return null;
    if (index >= warmupCount) {
      out.push(liveFromItem(ex, hist.byExercise[ex.id], it, hist.unit));
      continue;
    }
    const target = it.seconds && ex.logType === "timed" ? { sets: 1, repsLo: null, repsHi: null, seconds: it.seconds } : null;
    const built = buildLiveExercise(ex, undefined, { unit: hist.unit, count: 1, restSeconds: it.restSeconds, target });
    const reps = built.logType === "reps" ? repsFromTarget(it.reps) ?? 10 : null;
    out.push({ ...built, warmup: true, tip: null, sets: built.sets.slice(0, 1).map((s) => ({ ...s, weight: null, reps: reps ?? s.reps })) });
  }
  return out;
}

export function emptySet(ex: LiveExercise): LiveSet {
  const prev = ex.sets[ex.sets.length - 1];
  return { id: uid(), weight: prev?.weight ?? null, reps: prev?.reps ?? null, seconds: prev?.seconds ?? null, done: false, doneAt: null, pr: false };
}

const asEntry = (s: LiveSet, unit: WeightUnit): SetEntry => ({ weight: s.weight, reps: s.reps, seconds: s.seconds, unit });

/** Re-marks personal bests on an exercise's checked sets, in the order they were done. */
export function withPrs(ex: LiveExercise, unit: WeightUnit): LiveExercise {
  if (ex.logType !== "reps") return ex;
  const done = ex.sets.filter((s) => s.done).sort((a, b) => (a.doneAt ?? "").localeCompare(b.doneAt ?? ""));
  const flags = markPrs(ex.best ? [ex.best] : [], done.map((s) => asEntry(s, unit)));
  const prById = new Map(done.map((s, i) => [s.id, flags[i] ?? false]));
  return { ...ex, sets: ex.sets.map((s) => ({ ...s, pr: s.done ? prById.get(s.id) ?? false : false })) };
}

/** The warm-up moves of a running workout (empty for anything that isn't a generated workout). */
export const warmupExercises = (w: Pick<ActiveWorkout, "exercises">) => w.exercises.filter((e) => e.warmup);
/** The exercises of a running workout: everything that is logged, counted and saved. */
export const mainExercises = (w: Pick<ActiveWorkout, "exercises">) => w.exercises.filter((e) => !e.warmup);

/** The exercise being worked on: the first with an unchecked set (or the one tapped). Never a warm-up. */
export function currentKey(w: ActiveWorkout): string | null {
  const main = mainExercises(w);
  if (w.focusKey && main.some((e) => e.key === w.focusKey && e.sets.some((s) => !s.done))) return w.focusKey;
  return main.find((e) => e.sets.some((s) => !s.done))?.key ?? null;
}

/** Sets done and to do, without the warm-up. */
export function setCounts(w: ActiveWorkout) {
  let done = 0;
  let total = 0;
  for (const e of mainExercises(w)) {
    total += e.sets.length;
    done += e.sets.filter((s) => s.done).length;
  }
  return { done, total };
}

/** What gets saved: checked sets that have reps or time. A ticked warm-up is not a set, so it is left out. */
export function finishPayload(w: ActiveWorkout) {
  return mainExercises(w)
    .map((e) => ({
      exerciseId: e.exerciseId,
      sets: e.sets
        .filter((s) => s.done && ((s.reps ?? 0) > 0 || (s.seconds ?? 0) > 0))
        .map((s) => ({ weight: s.weight, unit: w.unit, reps: e.logType === "reps" ? s.reps : null, seconds: e.logType === "timed" ? s.seconds : null, doneAt: s.doneAt ?? new Date().toISOString() })),
    }))
    .filter((e) => e.sets.length > 0);
}

/** Ticks or unticks a warm-up move: no rest timer, no personal best, nothing logged. */
export function toggleWarmupDone(w: ActiveWorkout, key: string, nowIso: string): ActiveWorkout {
  return {
    ...w,
    exercises: w.exercises.map((e) => {
      if (e.key !== key || !e.warmup) return e;
      const done = !e.sets.every((s) => s.done);
      return { ...e, sets: e.sets.map((s) => ({ ...s, done, doneAt: done ? nowIso : null, pr: false })) };
    }),
  };
}

/** "10 reps" or "30 sec" beside a warm-up move. */
export function warmupDoseLine(e: Pick<LiveExercise, "logType" | "sets">): string {
  const s = e.sets[0];
  if (e.logType === "timed") return `${s?.seconds ?? 30} sec`;
  const reps = s?.reps ?? 10;
  return `${reps} ${reps === 1 ? "rep" : "reps"}`;
}

// ---------- The finished workout, for the done screen ----------

export type FinishedWorkout = {
  sessionId: string | null;
  title: string;
  workoutId: string | null;
  groupId: string | null;
  finishedAt: number;
  /** YYYY-MM-DD in the member's saved timezone when it finished. */
  localDate?: string;
  summary: WorkoutSummary;
  template: { exerciseId: string; sets: number; restSeconds: number; primary: string[] }[];
  /** New version only: every exercise left in the logger, sets = set rows. */
  fullTemplate?: { exerciseId: string; name: string; sets: number; restSeconds: number; primary: string[] }[];
  plan: PlanCheckIn | null;
};

const DONE_KEY = "pactara:finished-workout";

export function setFinishedWorkout(v: FinishedWorkout) {
  try {
    sessionStorage.setItem(DONE_KEY, JSON.stringify(v));
  } catch {
    /* noop */
  }
}

export function getFinishedWorkout(): FinishedWorkout | null {
  try {
    const raw = sessionStorage.getItem(DONE_KEY);
    return raw ? (JSON.parse(raw) as FinishedWorkout) : null;
  } catch {
    return null;
  }
}

export function clearFinishedWorkout() {
  try {
    sessionStorage.removeItem(DONE_KEY);
  } catch {
    /* noop */
  }
}

// ---------- The logged workout a check-in is posted with ----------

export type WorkoutCheckIn = { sessionId: string; title: string; line: string };
const CHECKIN_KEY = "pactara:workout-checkin";

export function setWorkoutCheckIn(v: WorkoutCheckIn) {
  try {
    sessionStorage.setItem(CHECKIN_KEY, JSON.stringify({ ...v, at: Date.now() }));
  } catch {
    /* noop */
  }
}

export function getWorkoutCheckIn(): WorkoutCheckIn | null {
  try {
    const raw = sessionStorage.getItem(CHECKIN_KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as WorkoutCheckIn & { at: number };
    if (!v.sessionId || Date.now() - v.at > 6 * 3600_000) {
      sessionStorage.removeItem(CHECKIN_KEY);
      return null;
    }
    return { sessionId: v.sessionId, title: v.title, line: v.line };
  } catch {
    return null;
  }
}

export function clearWorkoutCheckIn() {
  try {
    sessionStorage.removeItem(CHECKIN_KEY);
  } catch {
    /* noop */
  }
}

// ---------- "Just check in with a video" memory ----------

const QUICK_KEY = "pactara:quick-checkin";
type QuickState = { streak: number; everLogged: boolean };

function readQuick(): QuickState {
  try {
    const v = JSON.parse(localStorage.getItem(QUICK_KEY) ?? "null") as QuickState | null;
    return v && typeof v.streak === "number" ? v : { streak: 0, everLogged: false };
  } catch {
    return { streak: 0, everLogged: false };
  }
}

export function recordQuickPick(pick: "video" | "logged") {
  try {
    localStorage.setItem(QUICK_KEY, JSON.stringify(nextQuickPick(readQuick(), pick)));
  } catch {
    /* noop */
  }
}

/** True once someone has picked video-only 3 times in a row and never logged. */
export function checkInSkipsStartScreen(): boolean {
  return skipsStartScreen(readQuick());
}

const CAMERA_DIRECT_KEY = "pactara:camera-direct";
export function markCameraDirect(on: boolean) {
  try {
    if (on) sessionStorage.setItem(CAMERA_DIRECT_KEY, "1");
    else sessionStorage.removeItem(CAMERA_DIRECT_KEY);
  } catch {
    /* noop */
  }
}
export function cameraOpenedDirect(): boolean {
  try {
    return sessionStorage.getItem(CAMERA_DIRECT_KEY) === "1";
  } catch {
    return false;
  }
}
