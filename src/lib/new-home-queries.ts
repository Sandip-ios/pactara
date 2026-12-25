import { infiniteQueryOptions, queryOptions, type QueryClient } from "@tanstack/react-query";
import { getGroupsToday } from "@/lib/group-today.functions";
import { getNewHomePlanStatus } from "@/lib/home-today.functions";
import { getDailyWorkoutInputs } from "@/lib/daily-workout.functions";
import { getMealTile } from "@/lib/today-meal.functions";
import { getNewHomeFeed } from "@/lib/home-feed.functions";
import { getActivityUnreadCount } from "@/lib/notifications.functions";
import type { HomeCursor, HomeTab } from "@/lib/home-feed";
import { HOME_INITIAL_TAB } from "@/lib/home-feed";
import { appPrefsQuery, mealFlagQuery } from "@/lib/app-prefs";
import { myPlansQuery, plansQuery } from "@/lib/plan-queries";
import { exerciseLibraryQuery } from "@/lib/exercise-library";

/**
 * The new Home's first data, defined once: the Home screen reads these and the
 * launch warms exactly these (prefetchNewHome), so the two can't drift apart.
 * src/lib/__tests__/new-home-prefetch.test.tsx holds them together.
 */
export const groupsTodayQuery = queryOptions({ queryKey: ["groups-today"] as const, queryFn: () => getGroupsToday(), staleTime: 30_000 });

export const newActivityUnreadOptions = queryOptions({ queryKey: ["new-activity-unread"] as const, queryFn: () => getActivityUnreadCount(), staleTime: 30_000, refetchInterval: 60_000 });

export const newHomePlanStatusQuery = queryOptions({ queryKey: ["new-home-plan-status"] as const, queryFn: () => getNewHomePlanStatus(), staleTime: 30_000 });

export const dailyWorkoutQuery = (today: string) =>
  queryOptions({ queryKey: ["daily-workout", today] as const, queryFn: () => getDailyWorkoutInputs({ data: { today } }), staleTime: 5 * 60_000 });

export const mealTileQuery = (today: string) =>
  queryOptions({ queryKey: ["meal-tile", today] as const, queryFn: () => getMealTile({ data: { today } }), staleTime: 30_000 });

/** A feed page also carries each shown check-in's workout and meal; they go to the cards' own cache entries. */
export function seedFeedCards(client: QueryClient, cards: Awaited<ReturnType<typeof getNewHomeFeed>>["cards"] | undefined) {
  if (!cards) return;
  for (const [id, workout] of Object.entries(cards.workouts)) client.setQueryData(["checkin-workout", id], workout);
  for (const [id, meal] of Object.entries(cards.meals)) client.setQueryData(["meal-attachment", "checkin", id], meal);
}

export const homeFeedQuery = (tab: HomeTab) =>
  infiniteQueryOptions({
    queryKey: ["home-social-posts", tab] as const,
    queryFn: async ({ pageParam, client }) => {
      const { cards, ...page } = await getNewHomeFeed({ data: { tab, before: pageParam } });
      seedFeedCards(client, cards);
      return page;
    },
    initialPageParam: null as HomeCursor | null,
    getNextPageParam: (last) => last.next,
    staleTime: 30_000,
  });

export type NewHomeLaunch = { today: string; meals: boolean };

/** Every query the new Home shows its first screen from. `meals`: whether the meal tile is on for this member. */
export function newHomeLaunchKeys({ today, meals }: NewHomeLaunch): (readonly unknown[])[] {
  return [
    appPrefsQuery.queryKey,
    mealFlagQuery.queryKey,
    groupsTodayQuery.queryKey,
    newActivityUnreadOptions.queryKey,
    newHomePlanStatusQuery.queryKey,
    myPlansQuery.queryKey,
    plansQuery.queryKey,
    dailyWorkoutQuery(today).queryKey,
    exerciseLibraryQuery.queryKey,
    homeFeedQuery(HOME_INITIAL_TAB).queryKey,
    ...(meals ? [mealTileQuery(today).queryKey] : []),
  ];
}

/** Starts the new Home's data, with the same keys and options the screen uses; already fresh or in-flight entries are left alone. */
export function prefetchNewHome(queryClient: QueryClient, { today, meals }: NewHomeLaunch): void {
  void queryClient.prefetchQuery(appPrefsQuery);
  void queryClient.prefetchQuery(mealFlagQuery);
  void queryClient.prefetchQuery(groupsTodayQuery);
  void queryClient.prefetchQuery(newActivityUnreadOptions);
  void queryClient.prefetchQuery(newHomePlanStatusQuery);
  void queryClient.prefetchQuery(myPlansQuery);
  void queryClient.prefetchQuery(plansQuery);
  void queryClient.prefetchQuery(dailyWorkoutQuery(today));
  void queryClient.prefetchQuery(exerciseLibraryQuery);
  void queryClient.prefetchInfiniteQuery(homeFeedQuery(HOME_INITIAL_TAB));
  if (meals) void queryClient.prefetchQuery(mealTileQuery(today));
}
