import { Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { EXPLORE_RECHECK, exploreRecipeKey } from "@/lib/explore/explore-cache";
import { useExploreUserId } from "./use-explore-user";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronLeft, Plus } from "lucide-react";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";
import { getExploreRecipe } from "@/lib/explore/explore.functions";
import { explorePhotoUrl } from "@/lib/explore/explore-photos";
import { useBack } from "@/lib/use-back";
import { Circle, RecipeView, Shell } from "../RecipeView";
import { useSaveRecipe } from "./use-save-recipe";

/** One catalog recipe on its own, outside of any plan: no "Mark as eaten", no plan swaps, "Save to my meals" at the bottom. */
export function ExploreRecipe({ slug }: { slug: string }) {
  const version = useAppVersion();
  const prefs = useAppPrefs();
  const flag = useMealPlansFlag();
  const back = useBack({ to: "/discover/explore" });
  const load = useServerFn(getExploreRecipe);
  const userId = useExploreUserId();
  const on = flag.ready && flag.enabled && version === "new";
  // The server decides whether this member may see it (allergies, restrictions, foods they don't like, under 18).
  const q = useQuery({
    queryKey: exploreRecipeKey(userId, slug),
    queryFn: () => load({ data: { slug } }),
    enabled: on && !!userId,
    ...EXPLORE_RECHECK,
    retry: 1,
    // No connection: say so with Try again, rather than a page that loads forever.
    networkMode: "always",
  });
  const save = useSaveRecipe();
  if (prefs.isLoading || !flag.ready) return null;
  if (version !== "new") return <Navigate to="/groups" replace />;
  if (!flag.enabled) return <Navigate to="/discover/explore" replace />;
  const message = (title: string, text: string, retry?: () => void) => (
    <Shell>
      <div
        className="px-4"
        style={{ paddingTop: "calc(max(env(safe-area-inset-top), 44px) + 12px)" }}
      >
        <Circle label="Back" stone onClick={back}>
          <ChevronLeft size={24} />
        </Circle>
        <div className="px-4 pt-[22vh] text-center" role={retry ? "alert" : undefined}>
          <h1 className="text-[20px] font-extrabold">{title}</h1>
          <p className="mt-2 text-[15px]" style={{ color: "#57534E" }}>
            {text}
          </p>
          {retry && (
            <button
              type="button"
              onClick={retry}
              className="mt-5 h-12 rounded-full px-6 text-[16px] font-bold text-white"
              style={{ background: "#7C3AED" }}
            >
              Try again
            </button>
          )}
        </div>
      </div>
    </Shell>
  );
  if (q.isError)
    return message(
      "Couldn't load this recipe",
      "We only show a recipe once we know what you avoid. Check your connection and try again.",
      () => void q.refetch(),
    );
  if (q.isPending)
    return (
      <Shell>
        <div aria-busy aria-label="Loading recipe" className="h-[340px] bg-white" />
      </Shell>
    );
  if (!q.data)
    return message(
      "This recipe isn't available",
      "It may not fit what you told us you avoid or don't like.",
    );
  const saved = save.isPending ? !!save.variables?.save : q.data.saved;
  return (
    <RecipeView
      recipe={q.data.recipe}
      canSeeNutrition={q.data.canSeeNutrition}
      onBack={back}
      photoUrl={explorePhotoUrl(slug, "m")}
      bottom={
        <button
          type="button"
          aria-pressed={saved}
          disabled={save.isPending}
          onClick={() => save.mutate({ slug, save: !saved })}
          className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full text-[17px] font-bold"
          style={
            saved
              ? { background: "#F3EEFF", color: "#6D28D9", border: "1.5px solid #7C3AED" }
              : { background: "#7C3AED", color: "#FFF" }
          }
        >
          {saved ? (
            <>
              <Check size={18} strokeWidth={3} aria-hidden /> Saved to your meals
            </>
          ) : (
            <>
              <Plus size={18} strokeWidth={3} aria-hidden /> Save to my meals
            </>
          )}
        </button>
      }
    />
  );
}
