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
  pickDailyFocus,
  type DailyStoryCard,
  type RecentPart,
} from "../daily-workout";
import type { SavedSplit } from "../training-split";
export { dailyWorkoutSeed } from "../daily-workout";
// Not used by Discover. It keeps the split rules in the file Home already downloads with its
// weekly plan; without this line the build cuts that file in two and Home's first download grows.
export { minutesLabel as keptWithWeekPlan } from "../week-plan";
import type { FocusKey, MatchExercise, MatchSetup } from "../workout-match";
import { DISCOVER_DAILY, type WallDaily } from "./explore-wall";

/** The 11, in Discover's order. One the library cannot fill for this member's equipment is left out. */
export function discoverDailyCards(input: {
  setup: MatchSetup | null;
  recent: readonly RecentPart[];
  localDate: string;
  seed: number;
  override: FocusKey[] | null;
  library: readonly MatchExercise[];
  split?: SavedSplit | null;
}): DailyStoryCard[] {
  // Read only: which one is today's pick, so that card is the workout Home shows for it (a split day keeps its extras).
  const pick = pickDailyFocus(input);
  const todayKey = pick.source === "split-rest" ? null : pick.focus.join(",");
  const cards: DailyStoryCard[] = [];
  for (const key of DISCOVER_DAILY) {
    const focus: FocusKey[] = [key];
    const isToday = key === todayKey;
    const daily = buildDailyWorkout({
      setup: input.setup,
      focus,
      library: input.library,
      localDate: input.localDate,
      seed: input.seed,
      split: isToday && pick.source === "split" ? pick.split : null,
    });
    if (daily) cards.push({ key, focus, isToday, daily });
  }
  return cards;
}

type Pictured = { imageStart: string | null; imagePeak: string | null; equipment: string };
/** The cards as the wall shows them. Each gets its own drawing where its exercises allow it. */
export function toWallDaily(
  cards: readonly DailyStoryCard[],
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
    };
  });
}
