import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

/**
 * iPhone widget data. Public path because the widget has no app session; the
 * handler requires a valid, unrevoked widget token (Bearer) before reading
 * anything and returns only that member's own day.
 */
const Query = z.object({ group: z.string().uuid().optional() });

export const Route = createFileRoute("/api/public/widget/today")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { widgetAdmin, widgetError, widgetJson } = await import("@/lib/widget-http.server");
        try {
          const admin = await widgetAdmin();
          const { widgetUser, loadWidgetInputs } = await import("@/lib/widget.server");
          const { userId } = await widgetUser(admin, request.headers.get("authorization"));
          const params = Query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
          const { widgetPayload } = await import("@/lib/widget-state");
          const inputs = await loadWidgetInputs(admin, userId, params.success ? params.data.group ?? null : null);
          return widgetJson(widgetPayload(inputs));
        } catch (err) {
          return widgetError(err);
        }
      },
    },
  },
});
