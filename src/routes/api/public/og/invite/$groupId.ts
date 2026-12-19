import { createFileRoute } from "@tanstack/react-router";

function escapeXml(s: string) {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]!));
}

/** One line that fits the card: cut on a word, with "..." when shortened. */
function fit(text: string, max: number): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 3);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}...`;
}

export const Route = createFileRoute("/api/public/og/invite/$groupId")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const groupId = String(params.groupId ?? "").trim();
        let crewName = "Join a crew on Pactara";
        let about = "Check in with a 5-second video and keep your streak going.";

        if (groupId) {
          try {
            const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
            const { data: group } = await supabaseAdmin
              .from("groups")
              .select("name, about").is("ended_at", null)
              .eq("id", groupId)
              .maybeSingle();
            if (group) {
              crewName = ((group.name as string) ?? "").trim() || crewName;
              about = ((group as { about?: string | null }).about ?? "").trim() || about;
            }
          } catch {
            // fall through to defaults
          }
        }

        const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#121214"/>
      <stop offset="100%" stop-color="#1C1C1F"/>
    </linearGradient>
    <radialGradient id="glow" cx="50%" cy="45%" r="55%">
      <stop offset="0%" stop-color="#7C3AED" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#7C3AED" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>

  <!-- Logo tile -->
  <g transform="translate(600 170)">
    <rect x="-70" y="-70" width="140" height="140" rx="36" fill="#ffffff"/>
    <text x="0" y="4" text-anchor="middle" dominant-baseline="central"
          font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
          font-size="96" font-weight="900" fill="#6D28D9">P</text>
  </g>

  <!-- Crew name -->
  <text x="600" y="350" text-anchor="middle"
        font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
        font-size="64" font-weight="900" fill="#ffffff">${escapeXml(fit(crewName, 30))}</text>

  <!-- About -->
  <text x="600" y="420" text-anchor="middle"
        font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
        font-size="30" font-weight="500" fill="#ffffff" fill-opacity="0.85">${escapeXml(fit(about, 64))}</text>

  <!-- Footer pill -->
  <g transform="translate(600 540)">
    <rect x="-170" y="-34" width="340" height="68" rx="34" fill="#FACC15"/>
    <text x="0" y="2" text-anchor="middle" dominant-baseline="central"
          font-family="Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
          font-size="28" font-weight="800" fill="#1C1917">Join the crew</text>
  </g>

</svg>`;

        return new Response(svg, {
          headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=300, s-maxage=3600",
          },
        });
      },
    },
  },
});
