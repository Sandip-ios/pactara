import { WidgetAuthError } from "./widget.server";

/** Shared response helpers for the widget endpoints: private, never cached. */
export const widgetJson = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export async function widgetAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

export function widgetError(err: unknown): Response {
  if (err instanceof WidgetAuthError) return widgetJson({ error: "signed_out" }, 401);
  console.error("[widget]", err instanceof Error ? err.message : err);
  return widgetJson({ error: err instanceof Error ? err.message : "Something went wrong" }, 400);
}
