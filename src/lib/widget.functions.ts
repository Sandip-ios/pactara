import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** A fresh widget token for the signed-in new-version member (the app stores it in the App Group). */
export const issueWidgetToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ token: string }> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { issueWidgetTokenFor } = await import("./widget.server");
    return { token: await issueWidgetTokenFor(supabaseAdmin, context.userId) };
  });
