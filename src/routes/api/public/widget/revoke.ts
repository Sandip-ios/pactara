import { createFileRoute } from "@tanstack/react-router";

/** Sign-out: the app presents its widget token to revoke it (no session needed, the token is the proof). */
export const Route = createFileRoute("/api/public/widget/revoke")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { widgetAdmin, widgetError, widgetJson } = await import("@/lib/widget-http.server");
        try {
          const { revokeWidgetToken } = await import("@/lib/widget.server");
          await revokeWidgetToken(await widgetAdmin(), request.headers.get("authorization"));
          return widgetJson({ ok: true });
        } catch (err) {
          return widgetError(err);
        }
      },
    },
  },
});
