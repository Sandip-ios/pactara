import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMyPlans, usePlans } from "@/components/plans/PlanBits";
import { useSavedQuiz } from "@/components/plans/QuizMatchCard";
import { listMyGroups } from "@/lib/groups.functions";
import { mealDiscoverRow } from "@/lib/meal-discover";
import { discoverCardMatch } from "@/lib/new-quiz";
import { matchPlans } from "@/lib/plan-quiz";
import type { SavedQuiz } from "@/lib/plan-quiz-saved";
import { weeklyTarget } from "@/lib/streak-rules";
import type { Plan } from "@/lib/workout-plans";
import { EXPLORE_RECHECK, explorePlanPhotosKey } from "@/lib/explore/explore-cache";
import { getExplorePlanPhotos } from "@/lib/explore/explore.functions";
import { allWallPlans, type WallPlan } from "@/lib/explore/explore-plans";
import { useMealDiscover } from "../DiscoverMealPlans";

/** The saved quiz's match, by the same rule Discover always used (the crew's days count too). */
function useWorkoutMatch(saved: SavedQuiz | null, plans: Plan[]) {
  const { data } = useQuery({
    queryKey: ["my-groups"],
    queryFn: () => listMyGroups(),
    staleTime: 60_000,
    enabled: !!saved,
  });
  const targets = (data?.groups ?? []).map((g) =>
    weeklyTarget({ frequency: g.frequency, days_per_week: g.daysPerWeek }),
  );
  const crewDays = targets.length ? Math.max(...targets) : null;
  return useMemo(
    () => (saved && plans.length ? matchPlans(plans, saved.answers, crewDays) : null),
    [plans, saved, crewDays],
  );
}

export type ExplorePlans = {
  /** Every plan this member can reach, current ones included (`mine`). Empty until everything has settled. */
  all: WallPlan[];
  /** Nothing is decided yet: the wall goes on without plans, the Plans tab waits. */
  loading: boolean;
  /** Workout plans, or meal plans, could not be loaded. */
  failed: boolean;
  savedQuiz: SavedQuiz | null;
  refetch: () => void;
};

/**
 * Plans for the wall, from the queries Discover already had: published workout plans, the
 * member's current plan and saved quiz, and the meal plans Discover lists for them (same rules:
 * the switch, under 18). Only the meal photos on meal plan tiles are new, picked on the server
 * from meals this member may see.
 */
export function useExplorePlans(
  userId: string | null,
  meals: { on: boolean; ready: boolean },
): ExplorePlans {
  const plans = usePlans();
  const mine = useMyPlans();
  const quiz = useSavedQuiz();
  const meal = useMealDiscover(meals.on);
  const loadPhotos = useServerFn(getExplorePlanPhotos);
  const photos = useQuery({
    queryKey: explorePlanPhotosKey(userId),
    queryFn: () => loadPhotos(),
    enabled: meals.on && !!userId,
    ...EXPLORE_RECHECK,
    retry: 1,
  });
  const match = useWorkoutMatch(quiz.data ?? null, plans.data ?? []);

  const workoutLoading = plans.isPending || mine.isPending || quiz.isPending;
  const mealLoading = !meals.ready || (meals.on && (meal.isPending || photos.isPending));
  const mealFailed = meals.on && (meal.isError || photos.isError || photos.data?.ok === false);
  const loading = workoutLoading || mealLoading;
  const active = mine.data?.active?.slug ?? null;
  const matchSlug = match && !active ? discoverCardMatch(match, null).plan.slug : null;
  const mealData = meals.on && !mealFailed ? meal.data : undefined;
  const cleared = photos.data?.ok ? photos.data.photos : null;

  const all = useMemo(() => {
    if (loading) return [];
    const row = mealData ? mealDiscoverRow(mealData) : null;
    return allWallPlans({
      workout: plans.data ?? null,
      activeWorkout: active,
      matchWorkout: matchSlug,
      meal: row && cleared ? row.plans : null,
      activeMeal: mealData?.active?.slug ?? null,
      matchMeal: row?.best ?? null,
      photos: cleared ?? {},
    });
  }, [loading, plans.data, active, matchSlug, mealData, cleared]);

  return {
    all,
    loading,
    failed: plans.isError || mealFailed,
    savedQuiz: quiz.data ?? null,
    refetch: () => {
      if (plans.isError) void plans.refetch();
      if (meal.isError) void meal.refetch();
      if (photos.isError || photos.data?.ok === false) void photos.refetch();
    },
  };
}
