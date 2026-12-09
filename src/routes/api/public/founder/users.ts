import { createFileRoute } from "@tanstack/react-router";

/**
 * Founder TV dashboard feed, called server-to-server. Public path, but every
 * request needs ?k= matching the DASH_TOKEN secret. Counts and first names only.
 */
const HEADERS = { "Cache-Control": "private, max-age=60", "X-Robots-Tag": "noindex" };

export const Route = createFileRoute("/api/public/founder/users")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env["DASH_TOKEN"];
        if (!secret) return Response.json({ error: "DASH_TOKEN not set" }, { status: 500, headers: HEADERS });
        const { tokenMatches, loadFounderUserStats } = await import("@/lib/founder-users-stats.server");
        if (!tokenMatches(new URL(request.url).searchParams.get("k"), secret)) {
          return Response.json({ error: "Private link required" }, { status: 401, headers: HEADERS });
        }
        try {
          return Response.json(await loadFounderUserStats(), { headers: HEADERS });
        } catch (err) {
          console.error("founder users stats failed", err);
          return Response.json({ error: "Stats unavailable" }, { status: 500, headers: HEADERS });
        }
      },
    },
  },
});
