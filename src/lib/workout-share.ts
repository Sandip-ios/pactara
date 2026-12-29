/**
 * Workout sharing rules (pure, no React, no network): copying a crewmate's
 * logged workout, the share-link snapshot, names and the words on screen.
 * Weights are never part of a copy or a snapshot.
 */
import { DEFAULT_REPS_HI, DEFAULT_REPS_LO, fmtDurationShort, plural, setsLogType, type LogType } from "@/lib/lift-rules";
import { clampSets } from "@/lib/workout-builder";
import { blocksOf, circuitTitle, cleanCircuits, hasCircuit, readCircuit, roundDose, workText, type Circuit } from "@/lib/workout-circuit";
import { itemSeconds, timeDoseSeconds, workoutMinutes } from "@/lib/workout-dose";
import { missedDayLabel } from "@/lib/streak-rules";
import { feedDayKey } from "@/lib/feed-view";
import { isUnder18 } from "@/lib/redesign-profile";

export const SHARE_ORIGIN = "https://pactara.lovable.app";
export const SHARE_CODE_LENGTH = 8;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
const NAME_MAX = 60;

/** One exercise of a saved workout (what `workouts.exercises` holds). */
export type TemplateItem = { exerciseId: string; sets: number; restSeconds?: number; seconds?: number; reps?: string; tip?: string; circuit?: Circuit };

/** One exercise of a share-link snapshot. */
export type SnapshotItem = {
  exerciseId: string;
  sets: number;
  /** "8-12" for rep moves (the default rule outside plans), null for timed ones. */
  repsTarget: string | null;
  /** Timed moves: seconds per set, when known. */
  secondsTarget: number | null;
  /** The author's own reps ("8", "10 each") and tip, when they set them (new version). */
  reps?: string;
  tip?: string;
  /** Rest after each set, when the author set one. */
  restSeconds?: number;
  /** The circuit it belongs to; `sets` is then the number of rounds. */
  circuit?: Circuit;
};

/** A share link as anyone may see it: no weights, history or crew info. */
export type PublicSharedWorkout = {
  code: string;
  name: string;
  ownerFirstName: string | null;
  ownerIdentityVisible: boolean;
  ownerAvatarUrl: string | null;
  ownerAvatarColor: string;
  exercises: (SnapshotItem & {
    name: string;
    imageStart: string | null;
    primary: string[];
    /** Detailed muscle tags when the exercise has them. */
    detail?: string[];
    equipment: string;
    logType: LogType;
  })[];
};

export const isShareCode = (s: unknown): s is string => typeof s === "string" && /^[A-Za-z0-9]{8}$/.test(s);

/** A short random code (8 letters/digits, no look-alikes). */
export function makeShareCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  const bytes = random(SHARE_CODE_LENGTH);
  let out = "";
  for (let i = 0; i < SHARE_CODE_LENGTH; i++) out += CODE_ALPHABET[(bytes[i] ?? 0) % CODE_ALPHABET.length];
  return out;
}

export const shareUrl = (code: string) => `${SHARE_ORIGIN}/w/${code}`;
export const shareTitle = (name: string) => `${name} · Pactara`;
export const shareText = (name: string) => `Try my ${name} on Pactara`;

export const firstNameOf = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] || "Someone";

/** Only a public adult with a confirmed birthday may be identified on a public workout link. */
export function sharedWorkoutOwnerVisible(
  owner: { is_private: boolean | null; birthday: string | null },
  today: Date = new Date(),
): boolean {
  return owner.is_private === false && !!owner.birthday && !isUnder18(owner.birthday, today);
}

/**
 * The name the copy gets: the workout's own title (or "Workout"), with
 * " (2)", " (3)"… when the member already has one by that name.
 */
export function uniqueWorkoutName(base: string | null | undefined, existing: readonly string[]): string {
  const name = (base ?? "").trim().slice(0, NAME_MAX) || "Workout";
  const taken = new Set(existing.map((n) => n.trim().toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  for (let i = 2; i < 1000; i++) {
    const suffix = ` (${i})`;
    const candidate = `${name.slice(0, NAME_MAX - suffix.length).trimEnd()}${suffix}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return name;
}

/**
 * A crewmate's logged workout as a saved workout: same exercises in the
 * same order, as many sets as they logged, reps left to the default 8–12
 * rule, timed moves keep their logged time as the target. No weights.
 */
export function itemsFromLoggedWorkout(
  exercises: readonly { exerciseId: string; logType: LogType; sets: readonly { seconds: number | null; reps?: number | null }[]; circuit?: Circuit; restSeconds?: number }[],
): TemplateItem[] {
  return cleanCircuits(exercises
    .filter((e) => e.sets.length > 0)
    .map((e) => {
      const item: TemplateItem = { exerciseId: e.exerciseId, sets: clampSets(e.sets.length) };
      if (setsLogType(e.sets, e.logType) === "timed") {
        const longest = Math.max(0, ...e.sets.map((s) => s.seconds ?? 0));
        if (longest > 0) item.seconds = longest;
      }
      if (e.circuit) {
        item.circuit = e.circuit;
        if (e.restSeconds) item.restSeconds = e.restSeconds;
        // In a circuit the reps are what a round asks for, so they are kept too.
        const reps = e.sets.map((s) => s.reps ?? 0).filter((n) => n > 0);
        if (!item.seconds && reps.length) item.reps = String(reps[0]);
      }
      return item;
    }));
}

/** The share-link snapshot of a saved workout. */
export function snapshotOf(items: readonly TemplateItem[], logTypeOf: (exerciseId: string) => LogType): SnapshotItem[] {
  return cleanCircuits(items).map((it) => {
    const seconds = itemSeconds(it);
    const timed = seconds != null || logTypeOf(it.exerciseId) === "timed";
    return {
      exerciseId: it.exerciseId,
      sets: it.circuit ? it.circuit.rounds : clampSets(it.sets),
      repsTarget: timed ? null : `${DEFAULT_REPS_LO}-${DEFAULT_REPS_HI}`,
      secondsTarget: seconds ?? (timed && it.seconds ? it.seconds : null),
      ...(it.reps ? { reps: it.reps } : {}),
      ...(it.tip ? { tip: it.tip } : {}),
      ...(it.restSeconds ? { restSeconds: it.restSeconds } : {}),
      ...(it.circuit ? { circuit: it.circuit } : {}),
    };
  });
}

/** Same name and same exercises → the same link is reused. */
export function snapshotKey(name: string, items: readonly SnapshotItem[]): string {
  const inCircuit = new Map(blocksOf(items).flatMap((b, n) => (b.type === "circuit" ? b.items.map((i) => [i, [n, b.circuit.rounds, b.circuit.restAfterRound]] as const) : [])));
  return JSON.stringify([name.trim(), items.map((i) => {
    const circuit = inCircuit.get(i);
    if (circuit) return [i.exerciseId, i.sets, i.repsTarget, i.secondsTarget, i.reps ?? null, i.tip ?? null, i.restSeconds ?? null, circuit];
    const base = [i.exerciseId, i.sets, i.repsTarget, i.secondsTarget];
    if (i.restSeconds) return [...base, i.reps ?? null, i.tip ?? null, i.restSeconds];
    return i.reps || i.tip ? [...base, i.reps ?? null, i.tip ?? null] : base;
  })]);
}

/** A snapshot written before time doses were understood said "8-12" beside a "20 sec" dose; the written dose wins. */
export function withDoseTargets<T extends SnapshotItem>(i: T): T {
  const seconds = timeDoseSeconds(i.reps);
  return seconds ? { ...i, repsTarget: null, secondsTarget: seconds } : i;
}

/**
 * The rest saved in the author's own workout, for lists that do not carry it
 * (Discover's snapshot, a logged session). Matched by exercise, in order.
 */
export function withSourceRest<T extends { exerciseId: string; restSeconds?: number }>(items: readonly T[], source: readonly TemplateItem[]): T[] {
  let from = 0;
  return items.map((i) => {
    const at = source.findIndex((s, n) => n >= from && s.exerciseId === i.exerciseId);
    if (at < 0) return i;
    from = at + 1;
    const rest = source[at]?.restSeconds;
    // Rest after a set of the source is not the rest between two exercises of a circuit, or the other way round.
    if (!!readCircuit((i as { circuit?: unknown }).circuit) !== !!readCircuit(source[at]?.circuit)) return i;
    return rest && !i.restSeconds ? { ...i, restSeconds: rest } : i;
  });
}

/**
 * The circuits saved in the author's own workout, for the Discover listing:
 * the database writes that snapshot, in the workout's order, without them.
 */
export function withSourceCircuits<T extends { exerciseId: string; sets: number; restSeconds?: number; circuit?: Circuit }>(items: readonly T[], source: readonly TemplateItem[]): T[] {
  if (!hasCircuit(source)) return items as T[];
  let from = 0;
  return cleanCircuits(items.map((i) => {
    const at = source.findIndex((s, n) => n >= from && s.exerciseId === i.exerciseId);
    const found = source[at];
    if (!found) return i;
    from = at + 1;
    const circuit = readCircuit(found.circuit);
    return circuit ? { ...i, circuit, ...(found.restSeconds ? { restSeconds: found.restSeconds } : {}) } : i;
  }));
}

/** Snapshot items as the minutes rule reads them. */
const snapshotMinutes = (items: readonly MetaItem[]) => workoutMinutes(items.map((i) => ({ sets: i.sets, reps: i.reps, seconds: i.secondsTarget, restSeconds: i.restSeconds, circuit: i.circuit })));
type MetaItem = Pick<SnapshotItem, "sets" | "reps" | "restSeconds" | "circuit"> & { secondsTarget?: number | null };

/** A snapshot saved into someone's My workouts. */
export function itemsFromSnapshot(items: readonly SnapshotItem[]): TemplateItem[] {
  return cleanCircuits(items.map((i) => {
    const out: TemplateItem = { exerciseId: i.exerciseId, sets: clampSets(i.sets) };
    const seconds = timeDoseSeconds(i.reps) ?? i.secondsTarget;
    if (seconds) out.seconds = seconds;
    if (i.reps) out.reps = i.reps;
    if (i.tip) out.tip = i.tip;
    if (i.restSeconds) out.restSeconds = i.restSeconds;
    if (i.circuit) out.circuit = i.circuit;
    return out;
  }));
}

/** One exercise of a circuit on the shared page: "15 reps", "10 each", "20 sec". */
export function circuitTargetLine(i: Pick<SnapshotItem, "reps" | "repsTarget" | "secondsTarget">): string {
  const dose = roundDose({ reps: i.reps || i.repsTarget?.replace("-", "–"), seconds: i.secondsTarget });
  return /\d$/.test(dose) ? `${dose} reps` : dose;
}

/** "3 sets · 8–12 reps" / "3 sets · 30 sec" / "2 sets". */
export function targetLine(i: Pick<SnapshotItem, "sets" | "repsTarget" | "secondsTarget">): string {
  const sets = plural(i.sets, "set");
  if (i.repsTarget) return `${sets} · ${i.repsTarget.replace("-", "–")} reps`;
  if (i.secondsTarget) return `${sets} · ${fmtDurationShort(i.secondsTarget)}`;
  return sets;
}

/** "4 exercises · 10 sets · about 40 min" */
export function sharedMeta(items: readonly MetaItem[]): string {
  if (!items.length) return "0 exercises";
  return `${plural(items.length, "exercise")} · ${workText(items, items.reduce((n, i) => n + i.sets, 0))} · about ${snapshotMinutes(items)} min`;
}

/** Link preview text. Private, under-18 and birthday-less owners stay unidentified. */
export function shareDescription(firstName: string | null, items: readonly MetaItem[]): string {
  const work = hasCircuit(items) ? `${workText(items, items.reduce((n, i) => n + i.sets, 0))} · ` : "";
  const details = `${plural(items.length, "exercise")} · ${work}about ${snapshotMinutes(items)} min`;
  return firstName ? `${firstName} shared a workout: ${details}` : `A workout shared on Pactara: ${details}`;
}

/** The feed sheet's "Ana · Yesterday": the post's day from the viewer's today. */
export function postDayLabel(postDate: string, viewerToday: string): string {
  return missedDayLabel(feedDayKey(postDate, viewerToday), viewerToday);
}

// ---- Sharing into a crew's chat ----

/** A crew in a Share panel (workouts and plans). */
export type ShareCrew = {
  id: string;
  name: string;
  emoji: string;
  memberCount: number;
  others: { id: string; name: string; avatarColor: string; avatarUrl: string | null }[];
};

/** Above the chat card: "Ana shared a workout" ("You shared a workout" on your own). */
export const chatShareLabel = (firstName: string, mine: boolean) => `${mine ? "You" : firstName} shared a workout`;

/** Push and notification text: "Ana shared a workout: Push day". */
export const chatSharePushText = (firstName: string, name: string) => `${firstName} shared a workout: ${name}`;

/**
 * The crews in the share panel: most recent chat message first; crews with
 * no messages yet follow, newest joined first. Crews with nobody else in
 * them (a solo pact while searching for a partner) are left out.
 */
export function orderCrewsForShare<T extends { id: string; othersCount: number; lastMessageAt: string | null; joinedAt: string }>(
  crews: readonly T[],
): T[] {
  return crews
    .filter((c) => c.othersCount > 0)
    .slice()
    .sort((a, b) => {
      if (a.lastMessageAt && b.lastMessageAt) return b.lastMessageAt.localeCompare(a.lastMessageAt);
      if (a.lastMessageAt) return -1;
      if (b.lastMessageAt) return 1;
      return b.joinedAt.localeCompare(a.joinedAt);
    });
}

/** Crews that already got this exact snapshot from you (a changed workout has a new code, so none). */
export function crewsAlreadySent(messages: readonly { groupId: string; code: string | null }[], code: string | null): string[] {
  if (!code) return [];
  return [...new Set(messages.filter((m) => m.code === code).map((m) => m.groupId))];
}

/** Share-card exercise line: "Barbell row · 4×8"; falls back to targetLine for timed or open sets. */
export function ogExerciseLine(i: Pick<SnapshotItem, "sets" | "repsTarget" | "secondsTarget" | "reps"> & { name: string }): string {
  const reps = i.reps?.trim() || i.repsTarget?.replace("-", "–");
  if (reps) return `${i.name} · ${i.sets}×${reps}`;
  return `${i.name} · ${targetLine(i)}`;
}

/** The share card's lines: a circuit is named once, with its rounds, above its exercises. */
export function ogLines(items: readonly (Pick<SnapshotItem, "sets" | "repsTarget" | "secondsTarget" | "reps" | "circuit"> & { name: string })[], limit = 3): string[] {
  return blocksOf(items)
    .flatMap((b) => (b.type === "single" ? [ogExerciseLine(b.item)] : [circuitTitle(b.items.length, b.circuit.rounds), ...b.items.map((i) => [i.name, circuitTargetLine(i)].filter(Boolean).join(" · "))]))
    .slice(0, limit);
}
