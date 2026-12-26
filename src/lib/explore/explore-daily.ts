/**
 * Discover's workouts for today, one per muscle or group. Built with the same builder, setup,
 * library, local date and seed as Home's row, so a group that is on both (Push, Legs) is the
 * very same workout. Discover has its own list; Home's row and today's pick are not touched.
 * Loaded only when the Exercises tab needs it: it brings the workout builder with it.
 */
import {
  buildDailyWorkout,
  dailyCounts,
  dailyMain,
  dailyStoryCoverId,
  equipmentText,
  HOME_STORY_GROUPS,
  NO_SETUP,
  pickDailyFocus,
  type DailyStoryCard,
  type DailyWorkout,
  type RecentPart,
} from "../daily-workout";
import type { SavedSplit } from "../training-split";
export { dailyWorkoutSeed } from "../daily-workout";
// Not used by Discover. It keeps the split rules in the file Home already downloads with its
// weekly plan; without this line the build cuts that file in two and Home's first download grows.
export { minutesLabel as keptWithWeekPlan } from "../week-plan";
import { allowedEquipment, type FocusKey, type MatchExercise, type MatchSetup } from "../workout-match";
import { DISCOVER_DAILY, type WallDaily } from "./explore-wall";

/** What a workout asks for beyond what the member said they have. The library has no bench field, so a bench is never named. */
export type DailyNeeds = "dumbbells" | "gym";
/** Which try gave the workout: 0 is the member's own setup, the rest are DAILY_STEPS in order. */
export type DiscoverDailyCard = DailyStoryCard & { needs: DailyNeeds | null; step: number };
export const DAILY_STEPS = [
  "Own setup",
  "Own equipment, one level up",
  "Plus dumbbells",
  "Plus dumbbells, one level up",
  "Full gym",
  "Full gym, one level up",
] as const;
/** Most workouts Discover shows as they are have at least this many exercises. */
export const DAILY_ENOUGH = 4;
const DAILY_LEAST = 3;
/** The single small muscles are complete with three; every other muscle or group still needs four. */
export function dailyEnoughExercises(key: FocusKey): number {
  return key === "biceps" || key === "triceps" ? DAILY_LEAST : DAILY_ENOUGH;
}

/** One level up: beginner to intermediate only. Never advanced unless that is the member's own level (then there is no step up). */
function levelUp(level: MatchSetup["level"]): MatchSetup["level"] | null {
  return level === "beginner" ? "intermediate" : null;
}
/** The setups to try after the member's own, in order; a try that equals an earlier one is skipped. Nothing here is saved. */
export function dailyFallbackSetups(own: MatchSetup): { step: number; setup: MatchSetup }[] {
  const up = levelUp(own.level);
  const eq = own.equipment.length ? own.equipment : (["bodyweight"] as MatchSetup["equipment"]);
  const withDumbbells: MatchSetup["equipment"] = eq.includes("dumbbells") ? eq : [...eq, "dumbbells"];
  const gym: MatchSetup["equipment"] = ["gym"];
  const tries: { step: number; setup: MatchSetup }[] = [];
  const seen = new Set([sig(allowedEquipment(eq), own.level)]);
  const add = (step: number, equipment: MatchSetup["equipment"], level: MatchSetup["level"] | null) => {
    if (!level) return;
    const key = sig(allowedEquipment(equipment), level);
    if (seen.has(key)) return;
    seen.add(key);
    tries.push({ step, setup: { ...own, equipment, level } });
  };
  add(1, eq, up);
  add(2, withDumbbells, own.level);
  add(3, withDumbbells, up);
  add(4, gym, own.level);
  add(5, gym, up);
  return tries;
}
const sig = (allowed: Set<string>, level: string) => `${[...allowed].sort().join(",")}|${level}`;

/**
 * From the exercises actually in the workout: what the member has not said they have. No saved
 * setup counts as no equipment. The warm-up is not judged: the shared builder may give anyone a
 * band warm-up (on Home too), and it is ticked apart from the exercises.
 */
export function dailyNeeds(
  w: DailyStoryCard["daily"]["workout"],
  setup: MatchSetup | null,
  equipmentOf: (id: string) => string | undefined,
): DailyNeeds | null {
  const has = allowedEquipment(setup?.equipment ?? []);
  const missing = new Set<string>();
  for (const m of w.moves) {
    const e = equipmentOf(m.exerciseId) ?? "other";
    if (!has.has(e)) missing.add(e);
  }
  if (!missing.size) return null;
  return [...missing].every((e) => e === "dumbbell") ? "dumbbells" : "gym";
}
export const DAILY_NEEDS_TEXT: Record<DailyNeeds, string> = { dumbbells: "Needs dumbbells", gym: "Needs a gym" };

/**
 * The 11, in Discover's order, always. One the member's own setup cannot fill (nothing, or fewer
 * than its minimum: 3 for Biceps and Triceps, 4 otherwise) is built with the next setup in
 * dailyFallbackSetups that gives enough; when none does, the one with the most exercises (3 at
 * least, the earliest try wins a tie). A workout Home
 * or Your week shows for today (HOME_STORY_GROUPS and today's pick) stays the very same workout
 * whenever it can be built at all. Only Discover's copy uses the other setups: nothing is saved.
 */
export function discoverDailyCards(input: {
  setup: MatchSetup | null;
  recent: readonly RecentPart[];
  localDate: string;
  seed: number;
  override: FocusKey[] | null;
  library: readonly MatchExercise[];
  split?: SavedSplit | null;
}): DiscoverDailyCard[] {
  // Read only: which one is today's pick, so that card is the workout Home shows for it (a split day keeps its extras).
  const pick = pickDailyFocus(input);
  const todayKey = pick.source === "split-rest" ? null : pick.focus.join(",");
  const equipment = new Map(input.library.map((e) => [e.id, e.equipment]));
  const tries = dailyFallbackSetups(input.setup ?? NO_SETUP);
  const cards: DiscoverDailyCard[] = [];
  for (const key of DISCOVER_DAILY) {
    const focus: FocusKey[] = [key];
    const enough = dailyEnoughExercises(key);
    const isToday = key === todayKey;
    const build = (setup: MatchSetup | null) =>
      buildDailyWorkout({
        setup,
        focus,
        library: input.library,
        localDate: input.localDate,
        seed: input.seed,
        split: isToday && pick.source === "split" ? pick.split : null,
      });
    const size = (d: DailyWorkout | null) => (d ? dailyCounts(d.workout).exercises : 0);
    const own = build(input.setup);
    const shared = isToday || (HOME_STORY_GROUPS as readonly string[]).includes(key);
    let best: { daily: DailyWorkout; step: number } | null = own ? { daily: own, step: 0 } : null;
    if (!(own && (shared || size(own) >= enough))) {
      for (const t of tries) {
        const d = build(t.setup);
        if (!d) continue;
        if (!best || size(d) > size(best.daily)) best = { daily: d, step: t.step };
        if (size(d) >= enough) break;
      }
    }
    if (!best) continue;
    // Fewer than 3 is only shown when it is the very workout Home shows.
    if (size(best.daily) < DAILY_LEAST && !(shared && best.step === 0)) continue;
    if (best.step === 0) {
      // Untouched: the same object the shared builder gives Home.
      cards.push({ key, focus, isToday, daily: best.daily, step: 0, needs: null });
      continue;
    }
    const needs = dailyNeeds(best.daily.workout, input.setup, (id) => equipment.get(id));
    // The viewer's equipment line says what the exercises ask for, not the setup that was tried.
    const daily = { ...best.daily, equipment: needs ? DAILY_NEEDS_TEXT[needs] : equipmentText(input.setup) };
    cards.push({ key, focus, isToday, daily, step: best.step, needs });
  }
  return cards;
}

type Pictured = { imageStart: string | null; imagePeak: string | null; equipment: string };
/** The cards as the wall shows them. Each gets its own drawing where its exercises allow it. */
export function toWallDaily(
  cards: readonly (DailyStoryCard & { needs?: DailyNeeds | null })[],
  exercise: (id: string) => Pictured | undefined,
  date: string,
): WallDaily[] {
  const used = new Set<string>();
  return cards.map((card) => {
    const w = card.daily.workout;
    const main = dailyMain(w);
    const cover = dailyStoryCoverId(w, (id) => !!exercise(id)?.imageStart, used);
    if (cover) used.add(cover);
    const pic = cover ? exercise(cover) : undefined;
    return {
      focus: card.key as WallDaily["focus"],
      name: card.daily.title,
      date,
      minutes: w.minutes,
      exercises: dailyCounts(w).exercises,
      img: pic?.imageStart ?? null,
      img2: pic?.imagePeak ?? null,
      drawings: main
        .map((m) => exercise(m.exerciseId)?.imageStart)
        .filter((src): src is string => !!src)
        .slice(0, 4),
      gear: [...new Set(main.map((m) => exercise(m.exerciseId)?.equipment ?? "other"))],
      needs: card.needs ?? null,
    };
  });
}
