import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { saveExploreRecipe } from "@/lib/explore/explore.functions";
import type { ExploreMeals } from "@/lib/explore/explore.server";
import { EXPLORE_MEALS_KEY, EXPLORE_RECIPE_KEY } from "@/lib/explore/explore-cache";
import { newToast } from "../new-toast";

/** The member's own meals list (MealViews reads the same key). */
const MY_MEALS_KEY = ["my-meals"];

/** Applies the saved state to the wall's list right away, so every screen that reads it agrees. */
export function useSaveRecipe() {
  const save = useServerFn(saveExploreRecipe);
  const qc = useQueryClient();
  const set = (slug: string, on: boolean) =>
    qc.setQueriesData<ExploreMeals>({ queryKey: EXPLORE_MEALS_KEY }, (old) => {
      if (!old?.ok) return old;
      return {
        ...old,
        meals: old.meals.map((m) => {
          if (m.s !== slug) return m;
          const { h: _h, ...rest } = m;
          return on ? { ...rest, h: 1 as const } : rest;
        }),
      };
    });
  return useMutation({
    // Without a connection it fails at once (saved state back off, a message) instead of waiting silently.
    networkMode: "always",
    mutationFn: (v: { slug: string; save: boolean }) => save({ data: v }),
    onMutate: async (v) => {
      // A background check that is on its way would bring the saved state back.
      await qc.cancelQueries({ queryKey: EXPLORE_MEALS_KEY });
      set(v.slug, v.save);
    },
    onSuccess: (_r, v) => {
      newToast(v.save ? "Saved to your meals" : "Removed from your meals");
      void qc.invalidateQueries({ queryKey: MY_MEALS_KEY });
      void qc.invalidateQueries({ queryKey: EXPLORE_RECIPE_KEY });
    },
    onError: (_e, v) => {
      set(v.slug, !v.save);
      newToast(v.save ? "Couldn't save it. Try again." : "Couldn't remove it. Try again.");
    },
  });
}
