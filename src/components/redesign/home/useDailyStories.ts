import { useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useExerciseMap } from "@/lib/exercise-library";
import { getDailyWorkoutInputs, setDailyWorkoutFocus } from "@/lib/daily-workout.functions";
import type { DailyInputs } from "@/lib/daily-workout.server";
import { dailyStoryCards, dailyStoryCoverId, dailyWorkoutSeed } from "@/lib/daily-workout";
import type { FocusKey } from "@/lib/workout-match";
import { localDay, useUserId } from "../match/useMatchData";
import { newToast } from "../new-toast";

/**
 * Today's workout per muscle group (today's pick first) with one drawing each.
 * Shared by Home's story row and Discover's muscle tiles, so both open the same workouts.
 */
export function useDailyStories() {
  const qc = useQueryClient();
  const userId = useUserId();
  const today = localDay();
  const { data: lib, map } = useExerciseMap();
  const inputsFn = useServerFn(getDailyWorkoutInputs);
  const setFocusFn = useServerFn(setDailyWorkoutFocus);
  const key = ["daily-workout", today];
  const inputs = useQuery({ queryKey: key, queryFn: () => inputsFn({ data: { today } }), staleTime: 5 * 60_000 });

  const cards = useMemo(() => {
    if (!userId || !inputs.data || !lib?.length) return null;
    return dailyStoryCards({
      setup: inputs.data.setup,
      recent: inputs.data.recent,
      localDate: today,
      seed: dailyWorkoutSeed(userId, today),
      override: inputs.data.override,
      library: lib,
      split: inputs.data.split ?? null,
    });
  }, [userId, inputs.data, lib, today]);

  // One drawing per card, not repeated across cards when the workout has another.
  const covers = useMemo(() => {
    const used = new Set<string>();
    const out = new Map<string, string | null>();
    for (const card of cards ?? []) {
      const id = dailyStoryCoverId(card.daily.workout, (e) => !!map.get(e)?.imageStart, used);
      if (id) used.add(id);
      out.set(card.key, id);
    }
    return out;
  }, [cards, map]);

  const pickToday = (focus: FocusKey[]) => {
    const prev = qc.getQueryData<DailyInputs>(key);
    if (prev) qc.setQueryData<DailyInputs>(key, { ...prev, override: focus });
    setFocusFn({ data: { today, focus } }).catch(() => {
      if (prev) qc.setQueryData(key, prev);
      newToast("Couldn't change today's workout. Try again.");
    });
  };

  /** Everything the cards are built from has loaded (the cards can still be missing when the library can't build them). */
  const ready = !!userId && !!inputs.data && lib !== undefined;
  return { cards, covers, map, userId, today, inputs, pickToday, ready };
}
