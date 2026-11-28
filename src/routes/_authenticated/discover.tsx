import { createFileRoute, Outlet } from "@tanstack/react-router";

/** Shared parent for Discover lists; the index keeps the short URL redirect. */
export const Route = createFileRoute("/_authenticated/discover")({
  validateSearch: (s: Record<string, unknown>): { mealplans?: number } => s['mealplans'] === 1 || s['mealplans'] === '1' ? { mealplans: 1 } : s['mealplans'] === 0 || s['mealplans'] === '0' ? { mealplans: 0 } : {},
  component: Outlet,
  head: () => ({
    meta: [
      { title: "Discover · Pactara" },
      { name: "description", content: "Discover workout plans, workouts and meals on Pactara." },
      { property: "og:title", content: "Discover · Pactara" },
      { property: "og:description", content: "Discover workout plans, workouts and meals on Pactara." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});
