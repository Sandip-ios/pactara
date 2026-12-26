import { createFileRoute } from "@tanstack/react-router";
import { ExploreScreen } from "@/components/redesign/explore/ExploreScreen";

/** New Discover, part 1 (not linked from anywhere yet): the photo wall. `like` opens More like this as its own history step. */
export const Route = createFileRoute("/_authenticated/discover/explore")({
  validateSearch: (s: Record<string, unknown>): { like?: string } => {
    const like = s["like"];
    return typeof like === "string" && /^[me]\.[A-Za-z0-9_-]{1,140}$/.test(like) ? { like } : {};
  },
  // Signed-in only and not linked yet: a title is all it needs (anything here ships in the first download).
  head: () => ({ meta: [{ title: "Explore · Discover · Pactara" }] }),
  component: ExploreRoute,
});

function ExploreRoute() {
  const { like } = Route.useSearch();
  return <ExploreScreen like={like} />;
}
