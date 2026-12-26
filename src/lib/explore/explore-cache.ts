/**
 * The one place that knows what the new Discover keeps in memory about a member's meals.
 * The list and each recipe were filtered on the server for the answers the member had at that
 * moment (allergies, restrictions, foods they don't like), so they are only right for those
 * answers and for that member.
 */
import type { QueryClient } from "@tanstack/react-query";

const MEALS = "explore-meals";
const RECIPE = "explore-recipe";
const PLAN_PHOTOS = "explore-plan-photos";

/** Every member's wall list starts with this. */
export const EXPLORE_MEALS_KEY = [MEALS] as const;
/** Every recipe page starts with this. */
export const EXPLORE_RECIPE_KEY = [RECIPE] as const;

/** The meal photos on meal plan tiles: picked on the server from the meals this member may see. */
export const EXPLORE_PLAN_PHOTOS_KEY = [PLAN_PHOTOS] as const;
export const explorePlanPhotosKey = (userId: string | null) => [PLAN_PHOTOS, userId ?? ""] as const;

/** Kept per member, so one account can never be shown a list that was filtered for another. */
export const exploreMealsKey = (userId: string | null) => [MEALS, userId ?? ""] as const;
export const exploreRecipeKey = (userId: string | null, slug: string) =>
  [RECIPE, userId ?? "", slug] as const;

/**
 * Call after every save of a member's allergies, restrictions or foods they don't like, also
 * when the save failed part way. Throws away the wall's meals and every opened recipe: the old
 * ones are never shown again, the screens start over from their loading state.
 * (A test fails when a place that saves these answers does not call this.)
 */
export function forgetExploreMeals(queryClient: QueryClient): void {
  for (const queryKey of [EXPLORE_MEALS_KEY, EXPLORE_RECIPE_KEY, EXPLORE_PLAN_PHOTOS_KEY]) {
    // A screen that is open right now goes back to loading and asks again.
    void queryClient.resetQueries({ queryKey, type: "active" });
    queryClient.removeQueries({ queryKey, type: "inactive" });
  }
}

/**
 * Asked again every time the wall or a recipe opens, and when the app comes back to the front,
 * however fresh the copy is: the answers may have changed on another device. What is on screen
 * stays while it checks, and nothing moves when the reply is the same.
 */
export const EXPLORE_RECHECK = { staleTime: 0, refetchOnMount: "always" } as const;
