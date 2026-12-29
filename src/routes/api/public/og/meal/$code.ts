import { createFileRoute } from "@tanstack/react-router";

// 1200x630 link-preview card for /meal/<code>: only the public share fields.
export const Route = createFileRoute("/api/public/og/meal/$code")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { OG_HEADERS } = await import("@/lib/og-card.server");
        const { genericCard, mealCard } = await import("@/lib/og-cards.server");
        const { ideaEmoji } = await import("@/lib/instagram-import");
        const { mealPreviewLine } = await import("@/lib/meal-share");
        let png: Uint8Array;
        try {
          const { loadSharedMeal } = await import("@/lib/shared-meals.server");
          const meal = (await loadSharedMeal(String(params.code ?? "")))?.meal;
          png = meal ? await mealCard({ name: meal.name, line: mealPreviewLine(meal), emoji: ideaEmoji(meal.name, meal.sections.flatMap((s) => s.items)) }) : await genericCard();
        } catch (e) {
          console.error("[og/meal] render failed", e);
          png = await genericCard();
        }
        return new Response(png as BodyInit, { headers: OG_HEADERS });
      },
    },
  },
});
