import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

/** Widget "Nudge": token-checked, then the app's own nudge writer per crewmate (same limits and push). */
const Body = z.object({ groupId: z.string().uuid(), userIds: z.array(z.string().uuid()).min(1).max(12) });

export const Route = createFileRoute("/api/public/widget/nudge")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { widgetAdmin, widgetError, widgetJson } = await import("@/lib/widget-http.server");
        try {
          const admin = await widgetAdmin();
          const { widgetUser } = await import("@/lib/widget.server");
          const { userId } = await widgetUser(admin, request.headers.get("authorization"));
          const body = Body.parse(await request.json());
          const { sendNudge } = await import("@/lib/nudge.server");
          const results = [];
          for (const target of [...new Set(body.userIds)]) {
            try {
              results.push(await sendNudge(admin, userId, body.groupId, target));
            } catch (err) {
              results.push({ ok: false, message: err instanceof Error ? err.message : "Couldn't send that nudge" });
            }
          }
          return widgetJson({ ok: results.some((r) => r.ok), results });
        } catch (err) {
          return widgetError(err);
        }
      },
    },
  },
});
