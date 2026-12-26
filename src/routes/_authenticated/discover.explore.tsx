import { createFileRoute, redirect } from "@tanstack/react-router";
import { LIKE_KEY } from "@/lib/explore/explore-wall";

/** The wall's first address. It is the Discover tab now: links that were already shared land there, More like this included. */
export const Route = createFileRoute("/_authenticated/discover/explore")({
  validateSearch: (s: Record<string, unknown>): { like?: string } => {
    const like = s["like"];
    return typeof like === "string" && LIKE_KEY.test(like) ? { like } : {};
  },
  beforeLoad: ({ search }) => {
    throw redirect({ to: "/groups", search, replace: true });
  },
});
