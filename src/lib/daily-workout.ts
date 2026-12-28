/**
 * Daily recommended workout (new version Home card + 7 AM push). Pure: the
 * same member, local date and inputs always give the same workout, so the
 * card and the push agree and a refresh never changes it.
 */
import {
  buildMatches,
  buildSplitWorkout,
  equipmentLabel,
  FOCUSES,
  focusTitle,
  isFocusKey,
  orderMoves,
  partsForFocus,
  SPLIT_PART_FOCUS,
  type FocusKey,
  type MatchExercise,
  type MatchMove,
  type MatchSetup,
  type MatchWorkout,
} from "@/lib/workout-match";
import type { PostWorkout } from "@/lib/social-post-types";
import { partForDate, type SavedSplit, type SplitPart } from "@/lib/training-split";

/** Local hour the daily workout push goes out (never the reminder time). */
export const DAILY_WORKOUT_PUSH_HOUR = 7;
/** The Workout Match picker's cards, in the same order. */
export const DAILY_CHIPS: FocusKey[] = FOCUSES.map((focus) => focus.key);
/** The groups on Home's story row, in order; today's pick is added in front when it is not one of them. */
export const HOME_STORY_GROUPS: FocusKey[] = ["push", "pull", "legs", "full", "glutes", "core"];
/** Body parts compared for "trained least recently". */
export const LEAST_RECENT_CANDIDATES: FocusKey[][] = [["push"], ["pull"], ["legs"], ["core"]];
/** No setup: Mon..Sun. After Friday the cycle starts again. */
export const WEEKDAY_ROTATION: FocusKey[][] = [["glutes", "core"], ["push"], ["core"], ["pull"], ["full"], ["glutes", "core"], ["push"]];
export const NO_SETUP: MatchSetup = { equipment: ["bodyweight"], level: "beginner", goal: "muscle", minutes: 30 };
export const DAILY_WORKOUT_LINK = "/home?today=workout";

export type RecentPart = { part: string; day: string };

/** Stable 32-bit seed from member id + local date. */
export function dailyWorkoutSeed(userId: string, localDate: string): number {
  let h = 2166136261;
  for (const ch of `${userId}|${localDate}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h >>> 0;
}

/** Monday = 0 … Sunday = 6 for a yyyy-mm-dd. */
export function weekdayIndex(localDate: string): number {
  const d = new Date(`${localDate}T12:00:00Z`).getUTCDay();
  return (d + 6) % 7;
}

export function parseFocus(value: string | null | undefined): FocusKey[] | null {
  const keys = (value ?? "").split(",").filter(isFocusKey);
  return keys.length ? keys : null;
}

/** Today's split part with its extras. */
export type SplitPick = { part: SplitPart; abs: boolean; calves: boolean; calfSets: number; /** The exact workout, when it was saved from the public quiz. */ stored?: MatchWorkout | undefined };
/**
 * "split" carries the split day's part; "split-rest" is a rest day of the
 * split: no focus, no "today" workout and no 7 AM push.
 */
export type FocusPick =
  | { focus: FocusKey[]; source: "override" | "least-recent" | "rotation" }
  | { focus: FocusKey[]; source: "split"; split: SplitPick }
  | { focus: FocusKey[]; source: "split-rest" };

export function pickDailyFocus(input: {
  setup: MatchSetup | null;
  recent: readonly RecentPart[];
  localDate: string;
  seed: number;
  override: FocusKey[] | null;
  /** The member's saved training split, when they have one. */
  split?: SavedSplit | null;
}): FocusPick {
  if (input.override?.length) return { focus: input.override, source: "override" };
  const day = input.split ? partForDate(input.split, input.localDate) : null;
  if (day) {
    if (day.rest) return { focus: [], source: "split-rest" };
    return { focus: SPLIT_PART_FOCUS[day.part], source: "split", split: { part: day.part, abs: day.abs, calves: day.calves, calfSets: day.calfSets, ...(day.stored ? { stored: day.stored } : {}) } };
  }
  if (!input.setup) return { focus: WEEKDAY_ROTATION[weekdayIndex(input.localDate)] ?? ["full"], source: "rotation" };
  const scored = LEAST_RECENT_CANDIDATES.map((focus, i) => {
    const parts = new Set(partsForFocus(focus));
    let last = "";
    for (const r of input.recent) if (parts.has(r.part) && r.day > last) last = r.day;
    return { focus, last, tie: (input.seed + i * 2654435761) >>> 0 };
  });
  scored.sort((a, b) => (a.last < b.last ? -1 : a.last > b.last ? 1 : a.tie - b.tie));
  return { focus: scored[0]?.focus ?? ["full"], source: "least-recent" };
}

export function equipmentText(setup: MatchSetup | null): string {
  const eq = setup?.equipment ?? [];
  if (!eq.length || eq.every((e) => e === "bodyweight")) return "No equipment";
  return equipmentLabel(eq.filter((e) => e !== "bodyweight"));
}

export type DailyWorkout = { focus: FocusKey[]; title: string; equipment: string; workout: MatchWorkout };

/** Builds today's workout with the Workout Match engine; null when the library can't make one. */
export function buildDailyWorkout(input: {
  setup: MatchSetup | null;
  focus: FocusKey[];
  library: readonly MatchExercise[];
  localDate: string;
  seed: number;
  /** A split day: the part's workout with its abs and calves instead of the plain focus. */
  split?: SplitPick | null;
}): DailyWorkout | null {
  const s = input.setup ?? NO_SETUP;
  if (input.split?.stored) return { focus: SPLIT_PART_FOCUS[input.split.part], title: input.split.part, equipment: equipmentText(input.setup), workout: input.split.stored };
  if (input.split) {
    const built = buildSplitWorkout({
      ...input.split,
      equipment: s.equipment.length ? s.equipment : ["bodyweight"],
      level: s.level,
      goal: s.goal,
      minutes: s.minutes ?? 30,
      library: input.library,
      today: input.localDate,
      seed: input.seed,
    });
    return built ? { focus: built.focus, title: built.title, equipment: equipmentText(input.setup), workout: built.workout } : null;
  }
  const { workouts } = buildMatches({
    focus: input.focus,
    equipment: s.equipment.length ? s.equipment : ["bodyweight"],
    level: s.level,
    goal: s.goal,
    minutes: s.minutes ?? 30,
    library: input.library,
    history: [],
    today: input.localDate,
  });
  const workout = workouts.length ? workouts[input.seed % workouts.length] : undefined;
  if (!workout) return null;
  return { focus: input.focus, title: focusTitle(input.focus), equipment: equipmentText(input.setup), workout };
}

/** The exercises of a workout, in the one order every screen, Start and Save use. Warm-ups are not among them. */
export function dailyMain(w: MatchWorkout): MatchMove[] {
  return orderMoves(w.moves, w.focus);
}
/** The warm-up moves, shown and ticked apart from the exercises and never counted with them. */
export function dailyWarmup(w: MatchWorkout): MatchMove[] {
  return w.warmup;
}
/** Exercises and sets as every screen counts them: the main moves only. */
export function dailyCounts(w: MatchWorkout): { exercises: number; sets: number } {
  const main = dailyMain(w);
  return { exercises: main.length, sets: main.reduce((n, m) => n + m.dose.sets, 0) };
}

/** Same shape the feed post workout block reads: the exercises only, in their order. */
export function dailyPostWorkout(w: MatchWorkout, imageOf: (id: string) => string | null): PostWorkout {
  const moves = dailyMain(w).map((m) => {
    const reps = m.dose.seconds ? null : Number.parseInt(m.dose.reps, 10) || null;
    return {
      exerciseId: m.exerciseId,
      name: m.name,
      imageStart: imageOf(m.exerciseId),
      logType: m.dose.seconds ? ("timed" as const) : ("reps" as const),
      sets: Array.from({ length: m.dose.sets }, () => ({ reps, seconds: m.dose.seconds ?? null, isPr: false })),
    };
  });
  return { source: "saved", title: w.name, minutes: w.minutes, sets: moves.reduce((n, m) => n + m.sets.length, 0), prCount: 0, moves };
}

export type DailyPushCopy = { title: string; body: string };
export function dailyWorkoutPushCopy(
  input: { kind: "match"; name: string; minutes: number; equipment: string } | { kind: "plan"; plan: string; day: string; minutes: string | null },
): DailyPushCopy {
  if (input.kind === "plan") {
    return { title: `Today: ${input.plan} · ${input.day}`, body: input.minutes ? `${input.minutes} min. Tap to start.` : "Tap to start." };
  }
  const gear = input.equipment === "No equipment" ? "no equipment" : input.equipment.toLowerCase();
  return { title: `Today: ${input.name} 🔥`, body: `${input.minutes} min, ${gear}. Tap to start, or pick another body part.` };
}

export function shouldSendDailyWorkoutPush(i: {
  localHour: number;
  pushEnabled: boolean;
  settingEnabled: boolean;
  checkedInToday: boolean;
  loggedToday: boolean;
  restToday: boolean;
}): boolean {
  return i.localHour === DAILY_WORKOUT_PUSH_HOUR && i.pushEnabled && i.settingEnabled && !i.checkedInToday && !i.loggedToday && !i.restToday;
}

/** One story card on new Home: today's pick first, then one per HOME_STORY_GROUPS group. */
export type DailyStoryCard = { key: string; focus: FocusKey[]; isToday: boolean; daily: DailyWorkout };

/**
 * Home's story row. Today's pick (override respected) leads; every HOME_STORY_GROUPS
 * group follows (6 cards, or 7 when today's pick is outside them or combined) in order with its own workout from the same seed, setup and
 * library, so each one is stable for the day. Groups the library can't fill are left out.
 */
export function dailyStoryCards(input: {
  setup: MatchSetup | null;
  recent: readonly RecentPart[];
  localDate: string;
  seed: number;
  override: FocusKey[] | null;
  library: readonly MatchExercise[];
  /** The member's saved training split, when they have one. */
  split?: SavedSplit | null;
}): DailyStoryCard[] {
  const pick = pickDailyFocus(input);
  // A split rest day: the groups stay, none of them is today's.
  const rest = pick.source === "split-rest";
  const today = pick.focus;
  const todayKey = today.join(",");
  const groups: FocusKey[][] = rest ? HOME_STORY_GROUPS.map((k) => [k]) : [today, ...HOME_STORY_GROUPS.filter((k) => k !== todayKey).map((k) => [k])];
  const cards: DailyStoryCard[] = [];
  groups.forEach((focus, i) => {
    const isToday = !rest && i === 0;
    const daily = buildDailyWorkout({ setup: input.setup, focus, library: input.library, localDate: input.localDate, seed: input.seed, split: isToday && pick.source === "split" ? pick.split : null });
    if (daily) cards.push({ key: focus.join(","), focus, isToday, daily });
  });
  return cards;
}

/** "60 min · 8 moves" under a story card: the exercises, without the warm-up. */
export function dailyStoryMeta(w: MatchWorkout): string {
  const n = dailyCounts(w).exercises;
  return `${w.minutes} min · ${n} ${n === 1 ? "move" : "moves"}`;
}

/** "8 exercises · 27 sets · 60 min · Full gym" in the viewer: the exercises, without the warm-up. */
export function dailyViewerMeta(d: DailyWorkout): string {
  const { exercises, sets } = dailyCounts(d.workout);
  return `${exercises} ${exercises === 1 ? "exercise" : "exercises"} · ${sets} ${sets === 1 ? "set" : "sets"} · ${d.workout.minutes} min · ${d.equipment}`;
}

/** The drawing on a story card: the first main move with a picture not already on an earlier card, else any pictured move (a warm-up only when no main move has one). */
export function dailyStoryCoverId(w: MatchWorkout, hasImage: (id: string) => boolean, used: ReadonlySet<string> = new Set()): string | null {
  const ids = [...dailyMain(w), ...w.warmup].map((m) => m.exerciseId).filter(hasImage);
  return ids.find((id) => !used.has(id)) ?? ids[0] ?? null;
}

/** Viewer navigation: stays on the first/last card instead of wrapping; -1 when there are no cards. */
export function dailyViewerStep(index: number, delta: number, count: number): number {
  if (count <= 0) return -1;
  return Math.min(count - 1, Math.max(0, index + delta));
}
