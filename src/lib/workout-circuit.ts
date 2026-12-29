/**
 * Circuits: 2 or more exercises done back to back (one round), repeated for a
 * number of rounds. Pure. A circuit lives on the items of the `exercises`
 * list: consecutive items carry the same `circuit`, the rest between them is
 * each item's own `restSeconds`, and `sets` always equals `rounds`, so a
 * screen that knows nothing about circuits still shows sensible sets.
 */
import { MAX_SETS, MINUTES_PER_SET } from "@/lib/workout-builder";
import { doseSides, itemSeconds, type DoseItem } from "@/lib/workout-dose";
import { fmtDurationShort } from "@/lib/lift-rules";

export type Circuit = { id: string; rounds: number; restAfterRound: number };
type Raw = { circuit?: unknown; sets: number; restSeconds?: number | null | undefined };

export const MIN_ROUNDS = 1;
export const MAX_ROUNDS = 20;
export const MAX_CIRCUIT_REST = 600;
export const NEW_CIRCUIT = { rounds: 3, restAfterRound: 60 } as const;

export const clampRounds = (n: number) => Math.max(MIN_ROUNDS, Math.min(MAX_ROUNDS, Math.round(Number.isFinite(n) ? n : 1)));
export const clampRest = (n: number) => Math.max(0, Math.min(MAX_CIRCUIT_REST, Math.round(Number.isFinite(n) ? n : 0)));

/** findLastIndex, which older iPhones do not have. */
export function lastIndexOf<T>(list: readonly T[], test: (v: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i--) if (test(list[i] as T)) return i;
  return -1;
}

/** A stored or received circuit as a safe one; null when it is not a circuit. */
export function readCircuit(v: unknown): Circuit | null {
  if (!v || typeof v !== "object") return null;
  const c = v as Record<string, unknown>;
  const id = typeof c["id"] === "string" ? c["id"].trim().slice(0, 40) : "";
  if (!id) return null;
  return { id, rounds: clampRounds(Number(c["rounds"])), restAfterRound: clampRest(Number(c["restAfterRound"])) };
}

export type Block<T> = { type: "single"; item: T; start: number } | { type: "circuit"; circuit: Circuit; items: T[]; start: number };

/** The workout in its own order: normal exercises and circuits (a run of items with the same circuit id). Does not clean. */
export function blocksOf<T extends { circuit?: unknown }>(items: readonly T[]): Block<T>[] {
  const out: Block<T>[] = [];
  items.forEach((item, start) => {
    const circuit = readCircuit(item.circuit);
    const last = out[out.length - 1];
    if (!circuit) out.push({ type: "single", item, start });
    else if (last?.type === "circuit" && last.circuit.id === circuit.id) last.items.push(item);
    else out.push({ type: "circuit", circuit, items: [item], start });
  });
  return out;
}

export const circuitBlocks = <T extends { circuit?: unknown }>(items: readonly T[]) => blocksOf(items).filter((b): b is Extract<Block<T>, { type: "circuit" }> => b.type === "circuit");
export const hasCircuit = (items: readonly { circuit?: unknown }[]) => items.some((i) => readCircuit(i.circuit) !== null);

/** Cards on a screen: normal exercises that follow each other share one, every circuit has its own. `start` is the first item's place in the workout. */
export type Section<T> = { type: "normal"; items: T[]; start: number } | Extract<Block<T>, { type: "circuit" }>;
export function sectionsOf<T extends { circuit?: unknown }>(items: readonly T[]): Section<T>[] {
  const out: Section<T>[] = [];
  for (const b of blocksOf(items)) {
    const last = out[out.length - 1];
    if (b.type === "circuit") out.push(b);
    else if (last?.type === "normal") last.items.push(b.item);
    else out.push({ type: "normal", items: [b.item], start: b.start });
  }
  return out;
}

/** The next free id in this workout ("c1", "c2"): the same workout always gets the same ids. */
export function nextCircuitId(items: readonly { circuit?: unknown }[]): string {
  const used = new Set(items.map((i) => readCircuit(i.circuit)?.id));
  let n = 1;
  while (used.has(`c${n}`)) n++;
  return `c${n}`;
}

/**
 * An exercise that is no longer in a circuit: a normal one with a set per
 * round (at most what a normal exercise may have) and the rest that followed
 * a round, because that is now the rest after a set.
 */
export function toNormal<T extends Raw>(item: T): T {
  const c = readCircuit(item.circuit);
  const { circuit: _circuit, restSeconds: _rest, ...rest } = item;
  if (!c) {
    const { circuit: _none, ...plain } = item;
    return plain as T;
  }
  const seconds = c.restAfterRound || item.restSeconds || 0;
  return { ...rest, sets: Math.min(MAX_SETS, c.rounds), ...(seconds > 0 ? { restSeconds: Math.max(5, seconds) } : {}) } as T;
}

/** An exercise as a member of a circuit. `between` is the rest before the next exercise (0 = none). */
export function toMember<T extends Raw>(item: T, circuit: Circuit, between: number): T & { circuit: Circuit } {
  const { circuit: _circuit, restSeconds: _rest, ...rest } = item;
  return { ...rest, sets: circuit.rounds, ...(between > 0 ? { restSeconds: between } : {}), circuit } as unknown as T & { circuit: Circuit };
}

/**
 * The rules every read and write goes through. A run of 2 or more items with
 * one id is a circuit with the first item's rounds and rest; a run of 1 is a
 * normal exercise; an id used again further down is a circuit of its own.
 * A list without circuits comes back as the same list, untouched.
 */
export function cleanCircuits<T extends Raw>(items: readonly T[]): T[] {
  if (!items.some((i) => "circuit" in i)) return items as T[];
  const seen = new Set<string>();
  const taken = new Set(items.map((i) => readCircuit(i.circuit)?.id));
  return blocksOf(items).flatMap((b) => {
    if (b.type === "single") return [toNormal(b.item)];
    if (b.items.length < 2) return b.items.map(toNormal);
    let id = b.circuit.id;
    for (let n = 1; seen.has(id); n++) if (!taken.has(`c${n}`)) id = `c${n}`;
    seen.add(id);
    taken.add(id);
    const circuit = { ...b.circuit, id };
    return b.items.map((i) => toMember(i, circuit, clampRest(Number(i.restSeconds) || 0)));
  });
}

/** Every circuit as normal exercises (the classic logger, which has no circuits). */
export const withoutCircuits = <T extends Raw>(items: readonly T[]): T[] => (hasCircuit(items) ? items.map(toNormal) : (items as T[]));

/** The classic editor changes sets one exercise at a time: a circuit whose sets no longer match its rounds was turned into normal sets there. */
export function dropEditedCircuits<T extends Raw>(items: readonly T[]): T[] {
  if (!hasCircuit(items)) return items as T[];
  return blocksOf(items).flatMap((b) => {
    if (b.type === "single") return [b.item];
    if (b.items.every((i) => i.sets === b.circuit.rounds)) return b.items;
    return b.items.map((i) => ({ ...toNormal(i), sets: Math.min(MAX_SETS, i.sets) }));
  });
}

/**
 * The circuits of a finished workout, for lists built from its logged sets.
 * The set table does not know about circuits; the session's summary does, one
 * item per exercise in the same order.
 */
export type SessionItems = { items?: readonly { exerciseId: string; circuit?: unknown; restSeconds?: number }[] } | null | undefined;
export function withSessionCircuits<T extends { exerciseId: string }>(list: readonly T[], summary: SessionItems): (T & { circuit?: Circuit; restSeconds?: number })[] {
  const items = summary?.items ?? [];
  if (!hasCircuit(items)) return list as T[];
  let from = 0;
  return list.map((e) => {
    const at = items.findIndex((i, n) => n >= from && i.exerciseId === e.exerciseId);
    const item = items[at];
    if (!item) return e;
    from = at + 1;
    const circuit = readCircuit(item.circuit);
    return circuit ? { ...e, circuit, ...(item.restSeconds ? { restSeconds: item.restSeconds } : {}) } : e;
  });
}

/* ── Editing ───────────────────────────────────────────────────────── */

export const restBetweenOf = (items: readonly { restSeconds?: number | null | undefined }[]) => items.slice(0, Math.max(1, items.length - 1)).find((i) => (i.restSeconds ?? 0) > 0)?.restSeconds ?? 0;
const inCircuit = (i: { circuit?: unknown }, id: string) => readCircuit(i.circuit)?.id === id;

/** Appends picked exercises as one new circuit: 3 rounds, no rest between, 60 seconds after each round. */
export function addCircuit<T extends Raw>(items: readonly T[], picked: readonly T[]): T[] {
  if (picked.length < 2) return [...items];
  const circuit = { id: nextCircuitId(items), ...NEW_CIRCUIT };
  return [...items, ...picked.map((p) => toMember(p, circuit, 0))];
}

/** Adds exercises at the end of a circuit. */
export function addToCircuit<T extends Raw>(items: readonly T[], id: string, picked: readonly T[]): T[] {
  const members = items.filter((i) => inCircuit(i, id));
  const circuit = readCircuit(members[0]?.circuit);
  if (!circuit) return [...items];
  const at = lastIndexOf(items, (i) => inCircuit(i, id)) + 1;
  return [...items.slice(0, at), ...picked.map((p) => toMember(p, circuit, restBetweenOf(members))), ...items.slice(at)];
}

export function setCircuit<T extends Raw>(items: readonly T[], id: string, change: { rounds?: number; restBetween?: number; restAfterRound?: number }): T[] {
  return items.map((i) => {
    const c = readCircuit(i.circuit);
    if (c?.id !== id) return i;
    const next = {
      id,
      rounds: change.rounds === undefined ? c.rounds : clampRounds(change.rounds),
      restAfterRound: change.restAfterRound === undefined ? c.restAfterRound : clampRest(change.restAfterRound),
    };
    return toMember(i, next, change.restBetween === undefined ? i.restSeconds ?? 0 : clampRest(change.restBetween));
  });
}

export const ungroupCircuit = <T extends Raw>(items: readonly T[], id: string): T[] => items.map((i) => (inCircuit(i, id) ? toNormal(i) : i));
export const removeCircuit = <T extends Raw>(items: readonly T[], id: string): T[] => items.filter((i) => !inCircuit(i, id));

/** Puts a removed exercise back where it was, and back in its circuit when removing it had dissolved that circuit. */
export function restoreRemoved<T extends Raw & { key: string }>(now: readonly T[], before: readonly T[], key: string): T[] {
  const at = before.findIndex((i) => i.key === key);
  const item = before[at];
  if (!item || now.some((i) => i.key === key)) return [...now];
  const id = readCircuit(item.circuit)?.id;
  const gone = id !== undefined && !now.some((i) => inCircuit(i, id));
  const base = gone ? now.map((i) => (before.find((b) => b.key === i.key && inCircuit(b, id)) ?? i)) : [...now];
  const live = id === undefined ? undefined : base.find((i) => inCircuit(i, id));
  const circuit = readCircuit(live?.circuit);
  const back = circuit ? toMember(item, circuit, item.restSeconds ?? 0) : item;
  // Behind the nearest earlier neighbour that is still there.
  let to = 0;
  for (let n = at - 1; n >= 0; n--) {
    const found = base.findIndex((i) => i.key === before[n]?.key);
    if (found >= 0) { to = found + 1; break; }
  }
  return cleanCircuits([...base.slice(0, to), back, ...base.slice(to)]);
}

/** Rest steps of the settings sheet; an imported value in between stays until it is changed. */
export const REST_STEPS = [0, 10, 15, 20, 30, 45, 60, 90, 120, 180] as const;
export function stepRest(value: number, delta: 1 | -1): number {
  const next = delta > 0 ? REST_STEPS.find((s) => s > value) : [...REST_STEPS].reverse().find((s) => s < value);
  return next ?? value;
}
export const restText = (seconds: number) => (seconds > 0 ? `${seconds} sec` : "None");

/* ── Dragging ──────────────────────────────────────────────────────── */

type Edge = { key: string; circuit: Circuit; between: number };
/** The rows of the editor in order: exercises, and a circuit's header ("open") and footer ("close") around its own. */
export type Slot<T> = { type: "item"; key: string; item: T } | ({ type: "open" } & Edge) | ({ type: "close" } & Edge);

export function slotsOf<T extends Raw & { key: string }>(items: readonly T[]): Slot<T>[] {
  return blocksOf(items).flatMap((b): Slot<T>[] => {
    if (b.type === "single") return [{ type: "item", key: b.item.key, item: b.item }];
    const edge = { circuit: b.circuit, between: restBetweenOf(b.items) };
    return [
      { type: "open", key: `open-${b.circuit.id}`, ...edge },
      ...b.items.map((item): Slot<T> => ({ type: "item", key: item.key, item })),
      { type: "close", key: `close-${b.circuit.id}`, ...edge },
    ];
  });
}

/**
 * The dragged exercise put before the `to`-th of the other rows. Between a
 * circuit's header and footer it is part of that circuit, anywhere else a
 * normal exercise. `original` is the exercise as it was when the drag began,
 * so passing through a circuit changes nothing for good.
 */
export function moveExercise<T extends Raw & { key: string }>(items: readonly T[], original: T, to: number): T[] {
  const others = slotsOf(items).filter((s) => s.key !== original.key);
  const at = Math.max(0, Math.min(others.length, to));
  let inside: Edge | null = null;
  for (const s of others.slice(0, at)) if (s.type !== "item") inside = s.type === "open" ? s : null;
  const own = readCircuit(original.circuit);
  const placed = inside ? (own?.id === inside.circuit.id ? original : toMember(original, inside.circuit, inside.between)) : own ? toNormal(original) : original;
  return [...others.slice(0, at), { type: "item" as const, key: placed.key, item: placed }, ...others.slice(at)].flatMap((s) => (s.type === "item" ? [s.item] : []));
}

/** A whole circuit put before the `to`-th of the other blocks (exercises outside it, and other circuits). */
export function moveCircuit<T extends Raw>(items: readonly T[], id: string, to: number): T[] {
  const blocks = blocksOf(items);
  const mine = blocks.find((b) => b.type === "circuit" && b.circuit.id === id);
  if (!mine) return [...items];
  const others = blocks.filter((b) => b !== mine);
  return [...others.slice(0, to), mine, ...others.slice(to)].flatMap((b) => (b.type === "single" ? [b.item] : b.items));
}

/* ── Time ──────────────────────────────────────────────────────────── */

/** Seconds of one circuit when every exercise in it has a time; null otherwise. No rest after the last exercise of the last round. */
export function circuitSeconds(items: readonly DoseItem[], c: Pick<Circuit, "rounds" | "restAfterRound">): number | null {
  let round = 0;
  for (const [n, i] of items.entries()) {
    const work = itemSeconds(i);
    if (work === null) return null;
    round += work * doseSides(i.reps) + (n < items.length - 1 ? i.restSeconds ?? 0 : 0);
  }
  return round * c.rounds + c.restAfterRound * (c.rounds - 1);
}

/** Minutes of a workout with circuits: exercises with a time count their time and rest, exercises with reps the usual estimate per set. */
export function circuitWorkoutMinutes(items: readonly DoseItem[]): number {
  const perSet = MINUTES_PER_SET * 60;
  let total = 0;
  let trailing = 0;
  let reps = false;
  const count = (i: DoseItem) => {
    const work = itemSeconds(i);
    if (work === null) reps = true;
    return work === null ? perSet : work * doseSides(i.reps) + (i.restSeconds ?? 0);
  };
  for (const b of blocksOf(items)) {
    trailing = 0;
    if (b.type === "single") {
      total += Math.max(0, b.item.sets) * count(b.item);
      if (itemSeconds(b.item) !== null) trailing = b.item.restSeconds ?? 0;
      continue;
    }
    const timed = circuitSeconds(b.items, b.circuit);
    if (timed !== null) total += timed;
    else {
      const last = b.items[b.items.length - 1];
      const round = b.items.reduce((n, i) => n + count(i), 0) - (last && itemSeconds(last) !== null ? last.restSeconds ?? 0 : 0);
      total += round * b.circuit.rounds;
    }
  }
  const minutes = Math.max(0, total - trailing) / 60;
  return reps ? Math.max(5, Math.round(minutes / 5) * 5) : Math.max(1, Math.round(minutes));
}

/* ── Wording ───────────────────────────────────────────────────────── */

const many = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
export const circuitName = (exercises: number) => (exercises === 2 ? "Superset" : "Circuit");
export const roundsText = (n: number) => many(n, "round");
/** "Circuit · 3 rounds" */
export const circuitTitle = (exercises: number, rounds: number) => `${circuitName(exercises)} · ${roundsText(rounds)}`;

/** The title above the first exercise of a circuit in a plain list; null at any other row. */
export function circuitTitleAt(items: readonly { circuit?: unknown }[], index: number): string | null {
  const b = circuitBlocks(items).find((x) => x.start === index);
  return b ? circuitTitle(b.items.length, b.circuit.rounds) : null;
}

/** What to do in one round: "15", "10 each", "20 sec", "45 sec each"; empty when the workout does not say. */
export function roundDose(i: { reps?: unknown; seconds?: number | null | undefined }): string {
  const seconds = itemSeconds(i);
  if (seconds !== null) return `${fmtDurationShort(seconds)}${doseSides(i.reps) === 2 ? " each" : ""}`;
  return typeof i.reps === "string" ? i.reps.trim() : typeof i.reps === "number" ? String(i.reps) : "";
}

/** "20 sec, then 10 sec rest": one exercise of a circuit with the rest that really follows it. */
export function memberLine(items: readonly DoseItem[], index: number, c: Pick<Circuit, "rounds" | "restAfterRound">): string {
  const item = items[index];
  if (!item) return "";
  const dose = roundDose(item);
  const text = dose && itemSeconds(item) === null && /\d$/.test(dose) ? `${dose} reps` : dose;
  const rest = index < items.length - 1 ? item.restSeconds ?? 0 : c.rounds > 1 ? c.restAfterRound : 0;
  if (!rest) return text;
  return text ? `${text}, then ${rest} sec rest` : `${rest} sec rest`;
}

/** Under a circuit's title: "Rest 60 sec after each round". */
export function circuitRestLine(items: readonly { restSeconds?: number | null | undefined }[], c: Pick<Circuit, "rounds" | "restAfterRound">): string {
  const between = restBetweenOf(items);
  const after = c.rounds > 1 ? c.restAfterRound : 0;
  if (between && (after === between || c.rounds === 1)) return `Rest ${between} sec after each exercise`;
  if (between && after) return `Rest ${between} sec between, ${after} sec after each round`;
  if (between) return `Rest ${between} sec between exercises`;
  return after ? `Rest ${after} sec after each round` : `All ${items.length} in a row, no rest`;
}

/** For cards: "3 rounds" when the whole workout is one circuit, "3-round circuit" beside other exercises, "2 circuits"; null without one. */
export function circuitNote(items: readonly { circuit?: unknown }[]): string | null {
  const blocks = blocksOf(items);
  const circuits = blocks.filter((b) => b.type === "circuit");
  const first = circuits[0];
  if (!first || first.type !== "circuit") return null;
  if (blocks.length === 1) return roundsText(first.circuit.rounds);
  if (circuits.length > 1) return many(circuits.length, "circuit");
  return `${first.circuit.rounds}-round ${circuitName(first.items.length).toLowerCase()}`;
}

/** The rounds when the whole workout is one circuit, else null. */
export function wholeCircuitRounds(items: readonly { circuit?: unknown }[]): number | null {
  const [only, ...more] = blocksOf(items);
  return only?.type === "circuit" && !more.length ? only.circuit.rounds : null;
}

/** "9 sets", "3 rounds", or "19 sets · 3-round circuit". */
export function workText(items: readonly { circuit?: unknown }[], sets: number): string {
  const note = circuitNote(items);
  if (!note) return many(sets, "set");
  return wholeCircuitRounds(items) === null ? `${many(sets, "set")} · ${note}` : note;
}
