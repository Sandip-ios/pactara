import { createFileRoute, redirect } from "@tanstack/react-router";

// Old in-app path; the in-app follower lists now live at /m/<id>/follows.
export const Route = createFileRoute("/u/$handle_/follows")({
  validateSearch: (search: Record<string, unknown>): { socialTab?: "followers" | "following" } => (search["socialTab"] === "following" ? { socialTab: "following" } : search["socialTab"] === "followers" ? { socialTab: "followers" } : {}),
  beforeLoad: ({ params, search }) => {
    throw redirect({ to: "/m/$userId/follows", params: { userId: params.handle }, search: { socialTab: search.socialTab ?? "followers" }, replace: true });
  },
  head: () => ({ meta: [{ title: "Pactara" }, { name: "robots", content: "noindex" }] }),
});
