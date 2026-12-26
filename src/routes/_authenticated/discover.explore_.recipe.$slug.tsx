import { createFileRoute } from "@tanstack/react-router";
import { ExploreRecipe } from "@/components/redesign/explore/ExploreRecipe";

/** One recipe from the Discover wall, outside of any plan. */
export const Route = createFileRoute("/_authenticated/discover/explore_/recipe/$slug")({
  // Signed-in only and not linked yet: a title is all it needs (anything here ships in the first download).
  head: () => ({ meta: [{ title: "Recipe · Discover · Pactara" }] }),
  component: RecipeRoute,
});

function RecipeRoute() {
  const { slug } = Route.useParams();
  return <ExploreRecipe slug={slug} />;
}
