import { createFileRoute } from "@tanstack/react-router";

// 1200x630 link-preview card for /mp/<slug>. Unknown slug or meal plans off: plain Pactara card.
export const Route = createFileRoute("/api/public/og/meal-plan/$slug")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { OG_HEADERS } = await import("@/lib/og-card.server");
        const { genericCard, mealPlanCard } = await import("@/lib/og-cards.server");
        let png: Uint8Array;
        try {
          const { findSharedMealPlan } = await import("@/lib/meal-plans/public-meal-plan.server");
          const { DIET_EMOJI, dailyAverages } = await import("@/lib/meal-plans/plan-view");
          const plan = await findSharedMealPlan(String(params.slug ?? ""));
          png = plan
            ? await mealPlanCard({ name: plan.name, weeks: plan.weeks, kcal: dailyAverages(plan).kcal, emoji: DIET_EMOJI[plan.primary_diet] ?? "🥗" })
            : await genericCard();
        } catch (e) {
          console.error("[og/meal-plan] render failed", e);
          png = await genericCard();
        }
        return new Response(png as BodyInit, { headers: OG_HEADERS });
      },
    },
  },
});
