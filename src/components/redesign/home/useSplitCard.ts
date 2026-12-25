import { useCallback } from "react";
import { useExerciseMap } from "@/lib/exercise-library";
import { buildDailyWorkout, dailyWorkoutSeed, type DailyStoryCard, type SplitPick } from "@/lib/daily-workout";
import { SPLIT_PART_FOCUS } from "@/lib/workout-match";
import type { useDailyStories } from "./useDailyStories";

/**
 * A split workout for any date, built the way that day's daily workout is
 * (same setup, library and per-day seed), so the week page, the rest-day
 * "See workout" and that day's own tile all show the same exercises.
 * Today's card is Home's own (it knows about a swapped day).
 */
export function useSplitCard(stories: ReturnType<typeof useDailyStories>) {
  const { data: lib } = useExerciseMap();
  const { userId, today, cards } = stories;
  const inputs = stories.inputs.data;
  return useCallback((date: string, day: SplitPick): DailyStoryCard | null => {
    if (!userId || !inputs || !lib?.length) return null;
    const mine = date === today ? cards?.find((c) => c.isToday && c.focus.join(",") === SPLIT_PART_FOCUS[day.part].join(",")) : null;
    if (mine) return mine;
    const daily = buildDailyWorkout({ setup: inputs.setup, focus: SPLIT_PART_FOCUS[day.part], library: lib, localDate: date, seed: dailyWorkoutSeed(userId, date), split: day });
    return daily ? { key: `${date}:${day.part}`, focus: daily.focus, isToday: false, daily } : null;
  }, [userId, today, cards, inputs, lib]);
}
