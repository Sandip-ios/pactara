import { createFileRoute } from "@tanstack/react-router";

// 1200x630 link-preview card for /i/<shortcode>, from the stored import only.
// The creator's own photo is never used: workouts show our exercise drawing.
export const Route = createFileRoute("/api/public/og/import/$shortcode")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { OG_HEADERS } = await import("@/lib/og-card.server");
        const { genericCard, mealCard, workoutCard } = await import("@/lib/og-cards.server");
        const { dayLabel, ideaEmoji, importDose, isMealIdeas, isMultiDay } = await import("@/lib/instagram-import");
        let png: Uint8Array;
        try {
          const { loadImportPreview } = await import("@/lib/instagram-import.server");
          const found = await loadImportPreview(String(params.shortcode ?? ""));
          if (!found) png = await genericCard();
          else if (found.result.kind === "workout") {
            const r = found.result;
            const lines = isMultiDay(r) ? r.days.map(dayLabel) : r.exercises.map((e) => [e.name, importDose(e)].filter(Boolean).join(" · "));
            png = await workoutCard({ name: r.title, lines: lines.slice(0, 3), imageUrl: r.exercises.find((e) => e.image)?.image ?? null });
          } else {
            const r = found.result;
            png = await mealCard({ name: r.title, line: found.preview.line, emoji: ideaEmoji(r.title, isMealIdeas(r) ? r.mealIdeas.flatMap((i) => i.foods) : r.foods) });
          }
        } catch (e) {
          console.error("[og/import] render failed", e);
          png = await genericCard();
        }
        return new Response(png as BodyInit, { headers: OG_HEADERS });
      },
    },
  },
});
