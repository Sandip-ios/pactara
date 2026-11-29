import { createFileRoute, redirect } from "@tanstack/react-router";

// Partner matching is retired. Old links, bookmarks and push taps land on Home.
export const Route = createFileRoute("/_authenticated/partner")({
  beforeLoad: () => {
    throw redirect({ to: "/home", replace: true });
  },
});
