import { createFileRoute } from "@tanstack/react-router";

// 1200x630 link-preview card for /w/<code>: only the public share fields.
export const Route = createFileRoute("/api/public/og/workout/$code")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { OG_HEADERS } = await import("@/lib/og-card.server");
        const { genericCard, workoutCard } = await import("@/lib/og-cards.server");
        const { isShareCode, ogExerciseLine } = await import("@/lib/workout-share");
        let png: Uint8Array;
        try {
          const code = String(params.code ?? "");
          const { loadSharedWorkout } = await import("@/lib/shared-workouts.server");
          const w = isShareCode(code) ? (await loadSharedWorkout(code))?.workout : null;
          png = w
            ? await workoutCard({ name: w.name, lines: w.exercises.slice(0, 3).map(ogExerciseLine), imageUrl: w.exercises[0]?.imageStart ?? null })
            : await genericCard();
        } catch (e) {
          console.error("[og/workout] render failed", e);
          png = await genericCard();
        }
        return new Response(png as BodyInit, { headers: OG_HEADERS });
      },
    },
  },
});
