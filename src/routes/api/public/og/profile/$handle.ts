import { createFileRoute } from "@tanstack/react-router";

// 1200x630 link-preview card for /u/<handle>. Under 18, classic or unknown:
// a plain Pactara card that says nothing about the person.
export const Route = createFileRoute("/api/public/og/profile/$handle")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { OG_HEADERS } = await import("@/lib/og-card.server");
        const { genericCard, profileCard } = await import("@/lib/og-cards.server");
        const { cleanHandle } = await import("@/lib/public-profile");
        let png: Uint8Array;
        try {
          const handle = cleanHandle(String(params.handle ?? ""));
          const { loadPublicProfile, originalPublicAvatar } = await import("@/lib/public-profile.server");
          const p = handle ? await loadPublicProfile(handle, 400, "origin") : ({ state: "unavailable" } as const);
          png = p.state === "unavailable" ? await genericCard() : await profileCard(p, () => handle ? originalPublicAvatar(handle) : Promise.resolve(null));
        } catch (e) {
          console.error("[og/profile] render failed", e);
          png = await genericCard();
        }
        return new Response(png as BodyInit, { headers: OG_HEADERS });
      },
    },
  },
});
