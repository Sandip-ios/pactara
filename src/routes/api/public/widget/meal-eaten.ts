import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

/** Widget "Ate it": token-checked, then the same rules as the meal plan page's tick. */
const Body = z.object({
  slug: z.string().regex(/^[a-z0-9-]{1,80}$/),
  slot: z.enum(["breakfast", "lunch", "dinner", "snack1", "snack2"]),
  eatenOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const Route = createFileRoute("/api/public/widget/meal-eaten")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { widgetAdmin, widgetError, widgetJson } = await import("@/lib/widget-http.server");
        try {
          const admin = await widgetAdmin();
          const { widgetUser, widgetMealEaten } = await import("@/lib/widget.server");
          const { userId } = await widgetUser(admin, request.headers.get("authorization"));
          const body = Body.parse(await request.json());
          return widgetJson(await widgetMealEaten(admin, userId, body));
        } catch (err) {
          return widgetError(err);
        }
      },
    },
  },
});
