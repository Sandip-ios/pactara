import { createFileRoute, redirect } from "@tanstack/react-router";
import { getPublicProfile } from "@/lib/public-profile.functions";
import { publicProfileHead } from "@/lib/public-profile";
import { PublicProfileFrame } from "@/routes/u.$handle";

// Public adult lists keep their existing in-app destination. A private adult's
// signed-out link gets the same identity-free private screen as the profile.
export const Route = createFileRoute("/u/$handle_/follows")({
  validateSearch: (search: Record<string, unknown>): { socialTab?: "followers" | "following" } => (search["socialTab"] === "following" ? { socialTab: "following" } : search["socialTab"] === "followers" ? { socialTab: "followers" } : {}),
  loader: async ({ params, location }) => {
    const profile = await getPublicProfile({ data: { handle: params.handle } });
    if (profile.state !== "private") {
      const socialTab = (location.search as { socialTab?: "followers" | "following" }).socialTab ?? "followers";
      throw redirect({ to: "/m/$userId/follows", params: { userId: params.handle }, search: { socialTab }, replace: true });
    }
    return profile;
  },
  head: ({ params, loaderData }) => publicProfileHead(params.handle, loaderData),
  component: PrivateProfileFollowsPage,
});

function PrivateProfileFollowsPage() {
  const { handle } = Route.useParams();
  const profile = Route.useLoaderData();
  return <PublicProfileFrame profile={profile} handle={handle} />;
}
