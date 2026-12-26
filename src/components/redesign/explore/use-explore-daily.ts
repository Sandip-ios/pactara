import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { DailyStoryCard } from "@/lib/daily-workout";
import { getDailyWorkoutInputs } from "@/lib/daily-workout.functions";
import type { DailyInputs } from "@/lib/daily-workout.server";
import type { LibraryExercise } from "@/lib/exercise-library";
import type { WallDaily } from "@/lib/explore/explore-wall";
import { localDay } from "@/lib/local-day";

/**
 * The same cache entry Home's row reads (`dailyWorkoutQuery` in new-home-queries.ts; a test keeps
 * the two keys equal). Written out here because importing Home's queries, or the builder, would
 * make every visit to Discover download them.
 */
export const exploreDailyInputsKey = (today: string) => ["daily-workout", today] as const;

type Built = {
  userId: string;
  today: string;
  inputs: DailyInputs;
  library: readonly LibraryExercise[];
  cards: DailyStoryCard[];
  wall: WallDaily[];
};
/** The last build, kept for the visit: coming back to Discover shows them at once. */
let last: Built | null = null;

export type ExploreDaily = {
  /** Today's workouts as the wall shows them; null until they are built. */
  wall: WallDaily[] | null;
  /** The same workouts as the viewer opens them. */
  cards: DailyStoryCard[];
  userId: string | null;
  today: string;
  /** Built, or it turned out they cannot be (then the wall goes on without them). */
  done: boolean;
};

/**
 * Today's workouts by muscle for Discover. Reads the same loaded data as Home's row (the setup,
 * today's pick and the exercise library) and only starts once `on` is true (the Exercises tab,
 * a link to one, or a search), after the tiles already there have been painted.
 */
export function useExploreDaily(
  userId: string | null,
  library: readonly LibraryExercise[] | undefined,
  on: boolean,
): ExploreDaily {
  const today = localDay();
  const [wanted, setWanted] = useState(on);
  useEffect(() => {
    if (on) setWanted(true);
  }, [on]);
  const inputs = useQuery({
    queryKey: exploreDailyInputsKey(today),
    queryFn: () => getDailyWorkoutInputs({ data: { today } }),
    staleTime: 5 * 60_000,
    enabled: wanted && !!userId,
    retry: 1,
    // Without a connection it fails at once, and the wall goes on without them.
    networkMode: "always",
  });
  const [built, setBuilt] = useState<Built | null>(last);
  const [failed, setFailed] = useState(false);
  const data = inputs.data;
  useEffect(() => {
    if (!wanted || !userId || !data || !library?.length) return;
    if (
      last &&
      last.userId === userId &&
      last.today === today &&
      last.inputs === data &&
      last.library === library
    ) {
      setBuilt(last);
      return;
    }
    let off = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        void import("@/lib/explore/explore-daily").then((mod) => {
          if (off) return;
          setFailed(false);
          const byId = new Map(library.map((e) => [e.id, e]));
          const cards = mod.discoverDailyCards({
            setup: data.setup,
            recent: data.recent,
            localDate: today,
            seed: mod.dailyWorkoutSeed(userId, today),
            override: data.override,
            library,
            split: data.split ?? null,
          });
          last = {
            userId,
            today,
            inputs: data,
            library,
            cards,
            wall: mod.toWallDaily(cards, (id) => byId.get(id), today),
          };
          setBuilt(last);
        }, () => {
          // The builder's code could not be fetched (no connection).
          if (!off) setFailed(true);
        });
      }, 0);
    });
    return () => {
      off = true;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [wanted, userId, data, library, today]);

  const mine = built && built.userId === userId && built.today === today ? built : null;
  return {
    wall: mine?.wall ?? null,
    cards: mine?.cards ?? [],
    userId,
    today,
    done: !!mine || failed || inputs.isError || (library !== undefined && !library.length),
  };
}
