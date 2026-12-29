/**
 * Doing a circuit in the workout logger. Pure: the current round, checking
 * exercises off, rounds and removals, and the self-running timer. A round of
 * an exercise is one of its sets, so history, "last time" and personal bests
 * work with circuits as they do with sets.
 */
import type { ActiveWorkout, LiveExercise, LiveSet } from "@/lib/active-workout";
import { canCheckOffSet, fmtDurationShort } from "@/lib/lift-rules";
import { blocksOf, lastIndexOf, MAX_ROUNDS, readCircuit, type Block, type Circuit } from "@/lib/workout-circuit";

/** "Get ready" before the first exercise, and the cue to change sides. */
export const READY_SECONDS = 5;
export const SWITCH_SECONDS = 3;
/** No tick for this long means the app was not running: the timer stops where it was. */
export const GAP_MS = 2500;
const DEFAULT_WORK = 30;

export type RunPhase = "ready" | "work" | "switch" | "rest" | "roundRest";
/**
 * Where the timer is. In a rest, `round` and `exKey` are what comes next.
 * `endsAt` null = paused with `leftMs` to go. `single`: one timed exercise of
 * a circuit with reps, started from its own row.
 */
export type CircuitRun = {
  circuitId: string;
  phase: RunPhase;
  round: number;
  exKey: string;
  side: 1 | 2;
  /** Seconds of the whole period. */
  total: number;
  endsAt: number | null;
  leftMs: number;
  single?: true;
};

export type LiveCircuit = Extract<Block<LiveExercise>, { type: "circuit" }>;
type W = ActiveWorkout;

export function liveCircuit(w: Pick<W, "exercises">, id: string): LiveCircuit | null {
  return blocksOf(w.exercises).find((b): b is LiveCircuit => b.type === "circuit" && b.circuit.id === id) ?? null;
}

/** Every exercise has a time: the circuit runs itself. */
export const isTimedCircuit = (items: readonly LiveExercise[]) => items.length > 0 && items.every((e) => e.logType === "timed");
export const roundDone = (items: readonly LiveExercise[], round: number) => items.every((e) => e.sets[round]?.done);
const anyDone = (items: readonly LiveExercise[], round: number) => items.some((e) => e.sets[round]?.done);
/** Rounds in which at least one exercise was really done. */
export const doneRounds = (items: readonly LiveExercise[], rounds: number) => Array.from({ length: rounds }, (_, r) => anyDone(items, r)).filter(Boolean).length;

/** The round to work on: the last one begun, or the one after it when that is complete. Null when everything is done. */
export function currentRound(items: readonly LiveExercise[], rounds: number): number | null {
  let last = -1;
  for (let r = 0; r < rounds; r++) if (anyDone(items, r)) last = r;
  if (last < 0) return 0;
  if (!roundDone(items, last)) return last;
  if (last + 1 < rounds) return last + 1;
  const open = Array.from({ length: rounds }, (_, r) => r).find((r) => !roundDone(items, r));
  return open ?? null;
}

const mapEx = (w: W, key: string, fn: (e: LiveExercise) => LiveExercise): W => ({ ...w, exercises: w.exercises.map((e) => (e.key === key ? fn(e) : e)) });
const markSet = (w: W, key: string, round: number, nowIso: string): W =>
  mapEx(w, key, (e) => ({ ...e, sets: e.sets.map((s, i) => (i === round && canCheckOffSet(s, e) ? { ...s, done: true, doneAt: nowIso } : s)) }));

/** The rest bar after an exercise of a circuit with reps was checked off: after the round, between exercises, or none. */
function restAfterCheck(w: W, key: string, round: number, now: number): W["rest"] {
  const ex = w.exercises.find((e) => e.key === key);
  const c = readCircuit(ex?.circuit);
  const block = c ? liveCircuit(w, c.id) : null;
  if (!ex || !block || isTimedCircuit(block.items)) return w.rest;
  // Correcting an earlier round starts nothing.
  for (let r = round + 1; r < block.circuit.rounds; r++) if (anyDone(block.items, r)) return w.rest;
  const complete = roundDone(block.items, round);
  const seconds = !complete ? ex.restSeconds : round + 1 < block.circuit.rounds ? block.circuit.restAfterRound : 0;
  const label = complete ? `Rest · next: round ${round + 2}` : "Rest";
  return seconds > 0 ? { endsAt: now + seconds * 1000, total: seconds, label, exKey: key } : null;
}

/** Checks one exercise of a round off or on again. What was used is filled in for the next round. */
export function toggleCircuitSet(w: W, key: string, setId: string, now: number, withPrs: (e: LiveExercise, unit: W["unit"]) => LiveExercise): W {
  const ex = w.exercises.find((e) => e.key === key);
  const round = ex?.sets.findIndex((s) => s.id === setId) ?? -1;
  const set = ex?.sets[round];
  if (!ex || !set || (!set.done && !canCheckOffSet(set, ex))) return w;
  const done = !set.done;
  const next = mapEx(w, key, (e) =>
    withPrs({
      ...e,
      sets: e.sets.map((s, i) => {
        if (i === round) return { ...s, done, doneAt: done ? new Date(now).toISOString() : null };
        return done && i === round + 1 && !s.done ? { ...s, weight: set.weight, reps: set.reps, seconds: set.seconds } : s;
      }),
    }, w.unit));
  return done ? { ...next, rest: restAfterCheck(next, key, round, now) } : next;
}

/* ── Rounds and removing ───────────────────────────────────────────── */

const setCircuitOf = (w: W, circuit: Circuit, sets: (e: LiveExercise) => LiveSet[]): W => ({
  ...w,
  exercises: w.exercises.map((e) => (readCircuit(e.circuit)?.id === circuit.id ? { ...e, circuit, sets: sets(e) } : e)),
});

export function addRound(w: W, id: string, newSet: (e: LiveExercise) => LiveSet): W {
  const b = liveCircuit(w, id);
  if (!b || b.circuit.rounds >= MAX_ROUNDS) return w;
  const next = setCircuitOf(w, { ...b.circuit, rounds: b.circuit.rounds + 1 }, (e) => [...e.sets, newSet(e)]);
  return { ...next, circuitsDone: (w.circuitsDone ?? []).filter((x) => x !== id) };
}

/** Only while nothing in it is checked, and never the only round. */
export function canRemoveLastRound(b: LiveCircuit): boolean {
  return b.circuit.rounds > 1 && !anyDone(b.items, b.circuit.rounds - 1);
}
export function removeLastRound(w: W, id: string): W {
  const b = liveCircuit(w, id);
  if (!b || !canRemoveLastRound(b)) return w;
  const rounds = b.circuit.rounds - 1;
  const next = setCircuitOf(w, { ...b.circuit, rounds }, (e) => e.sets.slice(0, rounds));
  return w.circuitRun?.circuitId === id && w.circuitRun.round >= rounds ? { ...next, circuitRun: null } : next;
}

/** After anything was taken out: a circuit left with one exercise is a normal exercise, and a timer without its exercise stops. */
export function tidyLive(w: W): W {
  const blocks = blocksOf(w.exercises);
  const exercises = blocks.flatMap((b) => {
    if (b.type === "single" || b.items.length > 1) return b.type === "single" ? [b.item] : b.items;
    return b.items.map(({ circuit: _circuit, ...e }): LiveExercise => ({ ...e, restSeconds: b.circuit.restAfterRound || e.restSeconds || (e.logType === "timed" ? 60 : 90) }));
  });
  const run = w.circuitRun;
  const ok = !!run && exercises.some((e) => e.key === run.exKey && readCircuit(e.circuit)?.id === run.circuitId);
  return { ...w, exercises, ...(run && !ok ? { circuitRun: null } : {}) };
}

export function removeLive(w: W, keys: readonly string[]): W {
  return tidyLive({ ...w, exercises: w.exercises.filter((e) => !keys.includes(e.key)), rest: w.rest && keys.includes(w.rest.exKey) ? null : w.rest });
}

/** Another exercise in the same place: it takes over the circuit, the rest and the number of rounds. */
export function swapLive(w: W, key: string, built: LiveExercise): W {
  const next = {
    ...w,
    exercises: w.exercises.map((e) => {
      if (e.key !== key) return e;
      if (!e.circuit) return built;
      const rounds = e.circuit.rounds;
      const last = built.sets[built.sets.length - 1];
      const sets = Array.from({ length: rounds }, (_, i): LiveSet => {
        const s = built.sets[i] ?? (last ? { ...last, id: `${last.id}-${i}` } : { id: `${built.key}-${i}`, weight: null, reps: null, seconds: null, done: false, doneAt: null, pr: false });
        return built.logType === "timed" ? { ...s, seconds: e.logType === "timed" ? e.sets[i]?.seconds ?? DEFAULT_WORK : s.seconds ?? DEFAULT_WORK } : s;
      });
      return { ...built, circuit: e.circuit, restSeconds: e.restSeconds, sets };
    }),
  };
  return tidyLive(next);
}

/* ── The timer ─────────────────────────────────────────────────────── */

const workSeconds = (e: LiveExercise, round: number) => e.sets[round]?.seconds || DEFAULT_WORK;
type Step = Pick<CircuitRun, "phase" | "round" | "exKey" | "side" | "total">;

/** What follows a period, in the circuit as it is now; null after the very last exercise (no rest follows it). */
function stepAfter(b: LiveCircuit, run: CircuitRun, skipped = false): Step | null {
  const at = b.items.findIndex((e) => e.key === run.exKey);
  const ex = b.items[at];
  if (!ex) return null;
  const work = (e: LiveExercise, round: number, side: 1 | 2 = 1): Step => ({ phase: "work", round, exKey: e.key, side, total: workSeconds(e, round) });
  if (run.phase === "switch") return work(ex, run.round, 2);
  if (run.phase !== "work") return work(ex, run.round);
  if (ex.eachSide && run.side === 1 && !skipped) return { phase: "switch", round: run.round, exKey: ex.key, side: 2, total: SWITCH_SECONDS };
  if (run.single) return null;
  const next = b.items[at + 1];
  if (next) return ex.restSeconds > 0 ? { phase: "rest", round: run.round, exKey: next.key, side: 1, total: ex.restSeconds } : work(next, run.round);
  const first = b.items[0];
  if (!first || run.round + 1 >= b.circuit.rounds) return null;
  return b.circuit.restAfterRound > 0 ? { phase: "roundRest", round: run.round + 1, exKey: first.key, side: 1, total: b.circuit.restAfterRound } : work(first, run.round + 1);
}

const begin = (base: Pick<CircuitRun, "circuitId" | "single">, s: Step, startsAt: number | null): CircuitRun => ({ ...base, ...s, endsAt: startsAt === null ? null : startsAt + s.total * 1000, leftMs: s.total * 1000 });

/** Where "Start circuit" begins: after the last exercise already done, or the first one still open. */
function startPoint(b: LiveCircuit): { round: number; ex: LiveExercise } | null {
  const spots = Array.from({ length: b.circuit.rounds }, (_, round) => b.items.map((ex) => ({ round, ex }))).flat();
  const done = (s: { round: number; ex: LiveExercise }) => !!s.ex.sets[s.round]?.done;
  return spots[lastIndexOf(spots, done) + 1] ?? spots.find((s) => !done(s)) ?? null;
}

export function startCircuit(w: W, id: string, now: number): W {
  const b = liveCircuit(w, id);
  const from = b ? startPoint(b) : null;
  if (!b || !from) return w;
  return { ...w, rest: null, circuitRun: begin({ circuitId: id }, { phase: "ready", round: from.round, exKey: from.ex.key, side: 1, total: READY_SECONDS }, now) };
}

/** One timed exercise of a circuit with reps, from its row. It checks itself off when its time is up. */
export function startSingle(w: W, key: string, round: number, now: number): W {
  const ex = w.exercises.find((e) => e.key === key);
  const c = readCircuit(ex?.circuit);
  if (!ex || !c) return w;
  return { ...w, rest: null, circuitRun: begin({ circuitId: c.id, single: true }, { phase: "work", round, exKey: key, side: 1, total: workSeconds(ex, round) }, now) };
}

export const msLeft = (run: CircuitRun, now: number) => (run.endsAt === null ? run.leftMs : Math.max(0, run.endsAt - now));

/** Stops where it is. `lastSeen` is the last moment the timer was known to be running. */
export function pauseRun(w: W, now: number, lastSeen = now): W {
  const run = w.circuitRun;
  if (!run || run.endsAt === null) return w;
  const at = now - lastSeen > GAP_MS || now < lastSeen ? lastSeen : now;
  return { ...w, circuitRun: { ...run, endsAt: null, leftMs: Math.min(run.total * 1000, Math.max(0, run.endsAt - at)) } };
}

export function resumeRun(w: W, now: number): W {
  const run = w.circuitRun;
  return run && run.endsAt === null ? { ...w, rest: null, circuitRun: { ...run, endsAt: now + run.leftMs } } : w;
}

/** A stored timer is always paused: it is exact when the app was left normally, and at the last start of a period or resume otherwise. */
export const storedRun = (run: CircuitRun | null | undefined): CircuitRun | null => (run ? { ...run, endsAt: null } : null);

const finishRun = (w: W, run: CircuitRun): W => ({ ...w, circuitRun: null, ...(run.single ? {} : { circuitsDone: [...(w.circuitsDone ?? []).filter((x) => x !== run.circuitId), run.circuitId] }) });

/**
 * One look at the clock. A period that is over is followed by the next one,
 * counted from when it should have ended, so nothing drifts; a work period
 * that ran out marks its set done. After a gap (the phone slept) it pauses at
 * the last known moment instead. `entered` lists the periods that began.
 */
export function tickRun(w: W, now: number, lastSeen: number): { w: W; entered: (RunPhase | "done")[] } {
  const entered: (RunPhase | "done")[] = [];
  let next = w;
  if (!w.circuitRun || w.circuitRun.endsAt === null) return { w, entered };
  if (now - lastSeen > GAP_MS || now < lastSeen - 1000) return { w: pauseRun(w, now, lastSeen), entered };
  for (let run: CircuitRun | null | undefined = next.circuitRun; run?.endsAt != null && run.endsAt <= now; run = next.circuitRun) {
    const b = liveCircuit(next, run.circuitId);
    if (!b) return { w: { ...next, circuitRun: null }, entered };
    const step = stepAfter(b, run);
    const worked = run.phase === "work" && step?.phase !== "switch";
    if (worked) {
      next = markSet(next, run.exKey, run.round, new Date(run.endsAt).toISOString());
      if (run.single) next = { ...next, rest: restAfterCheck(next, run.exKey, run.round, now) };
    }
    next = step ? { ...next, circuitRun: begin(run, step, run.endsAt) } : finishRun(next, run);
    entered.push(step?.phase ?? "done");
  }
  return { w: next, entered };
}

/** Goes on to the next period. A skipped exercise is not marked done; a paused timer stays paused. */
export function skipRun(w: W, now: number): W {
  const run = w.circuitRun;
  const b = run ? liveCircuit(w, run.circuitId) : null;
  if (!run || !b) return w;
  const step = stepAfter(b, run, true);
  return step ? { ...w, circuitRun: begin(run, step, run.endsAt === null ? null : now) } : finishRun(w, run);
}

/** The card is a compact "done" line: it ran to the end, or everything in it is checked. */
export function circuitIsDone(w: Pick<W, "circuitRun" | "circuitsDone">, b: LiveCircuit): boolean {
  if (w.circuitRun?.circuitId === b.circuit.id && !w.circuitRun.single) return false;
  return (w.circuitsDone ?? []).includes(b.circuit.id) || currentRound(b.items, b.circuit.rounds) === null;
}

/* ── What the timer card says ──────────────────────────────────────── */

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
const doseOf = (e: LiveExercise, round: number) => `${fmtDurationShort(workSeconds(e, round))}${e.eachSide ? " each" : ""}`;

export type TimerView = {
  label: string;
  tone: "ready" | "work" | "rest";
  big: string;
  /** How much of the ring is filled, 0 to 1. */
  ring: number;
  left: string;
  right: string;
  title: string;
  sub: string;
  skip: "Skip" | "Skip rest";
  list: "This round" | "Next round";
  /** The round the list below shows. */
  round: number;
  /** One entry per round, 0 to 1 filled; "done" and "todo" are plain. */
  segments: ("done" | "todo" | number)[];
  /** Read out when it changes; no seconds in it that count down. */
  spoken: string;
};

export function timerView(b: LiveCircuit, run: CircuitRun | null, now: number): TimerView {
  const { rounds, restAfterRound } = b.circuit;
  const n = b.items.length;
  const from = startPoint(b);
  const round = run?.round ?? from?.round ?? 0;
  const at = Math.max(0, b.items.findIndex((e) => e.key === (run?.exKey ?? from?.ex.key)));
  const ex = b.items[at] ?? b.items[0];
  if (!ex) throw new Error("A circuit has exercises");
  const ms = run ? msLeft(run, now) : 0;
  const secs = Math.ceil(ms / 1000);
  const part = run ? Math.min(1, ms / (run.total * 1000)) : 0;
  const name = (e: LiveExercise) => e.name;
  const restAfter = at < n - 1 ? ex.restSeconds : round + 1 < rounds ? restAfterRound : 0;
  const next = b.items[at + 1];
  const after = restAfter ? `, after ${restAfter} sec rest` : "";
  const working = run?.phase === "work" || run?.phase === "switch";
  const inRoundRest = run?.phase === "roundRest";
  const progress = working ? (at + (run?.phase === "work" ? (1 - part + (ex.eachSide && run.side === 2 ? 1 : 0)) / (ex.eachSide ? 2 : 1) : 0.5)) / n : at / n;
  const base = {
    ring: part,
    left: inRoundRest ? `Round ${round} done` : `Round ${round + 1} of ${rounds}`,
    right: inRoundRest ? `${rounds - round} ${rounds - round === 1 ? "round" : "rounds"} left` : !run || run.phase === "ready" ? `${n} exercises` : `Exercise ${at + 1} of ${n}`,
    list: inRoundRest ? ("Next round" as const) : ("This round" as const),
    round,
    segments: Array.from({ length: rounds }, (_, r) => (r < round ? ("done" as const) : r > round || inRoundRest ? ("todo" as const) : progress)),
    skip: "Skip" as "Skip" | "Skip rest",
  };
  const dose = `${doseOf(ex, round)}${restAfter ? `, then ${restAfter} sec rest` : ""}`;
  if (!run) {
    // Added up set by set: a round's seconds can differ.
    const work = b.items.reduce((sum, e) => sum + e.sets.reduce((s, _x, r) => s + workSeconds(e, r) * (e.eachSide ? 2 : 1), 0), 0);
    const rest = b.items.slice(0, -1).reduce((s, e) => s + e.restSeconds, 0) * rounds + restAfterRound * (rounds - 1);
    return { ...base, label: "Total time", tone: "work", big: clock(work + rest), title: name(ex), sub: dose, spoken: "" };
  }
  if (run.phase === "ready") return { ...base, label: "Get ready", tone: "ready", big: String(secs), title: name(ex), sub: dose, spoken: `Get ready. ${ex.name}, ${doseOf(ex, round)}.` };
  if (run.phase === "switch") return { ...base, label: "Switch sides", tone: "ready", big: String(secs), title: name(ex), sub: "Now the other side", spoken: "Switch sides." };
  if (run.phase === "work") {
    const then = next ? `Next: ${next.name}${after}` : round + 1 < rounds ? `Next: Round ${round + 2}${after}` : "Last one";
    const side = ex.eachSide ? `Side ${run.side} of 2` : null;
    return { ...base, label: "Work", tone: "work", big: clock(secs), title: name(ex), sub: side && run.side === 1 ? `${side}, then switch` : side ? `${side}. ${then}` : then, spoken: `${ex.name}, ${fmtDurationShort(run.total)}.${side ? ` ${side}.` : ""}` };
  }
  return {
    ...base,
    label: "Rest",
    tone: "rest",
    big: clock(secs),
    title: "Catch your breath",
    sub: inRoundRest ? `Next: Round ${round + 1}, starting with ${ex.name}` : `Next: ${ex.name}, ${doseOf(ex, round)}`,
    skip: "Skip rest",
    spoken: inRoundRest ? `Round ${round} done. Rest ${run.total} seconds.` : `Rest ${run.total} seconds. Next: ${ex.name}.`,
  };
}

/** One row under the timer card: how that exercise stands in the round shown. */
export function rowState(b: LiveCircuit, run: CircuitRun | null, view: TimerView, ex: LiveExercise): { status: "done" | "now" | "skipped" | "todo"; text: string } {
  if (ex.sets[view.round]?.done) return { status: "done", text: "Done" };
  const at = b.items.indexOf(ex);
  const current = b.items.findIndex((e) => e.key === run?.exKey);
  if (run && (run.phase === "work" || run.phase === "switch") && at === current) return { status: "now", text: "Now" };
  if (run && run.phase !== "roundRest" && at < current) return { status: "skipped", text: "Skipped" };
  return { status: "todo", text: doseOf(ex, view.round) };
}
