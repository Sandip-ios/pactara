import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Own-user summary for the new-version trial-ended paywall. */
export const getTrialEndedSummary = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { loadTrialEndedSummary } = await import("./trial-ended.server");
    return loadTrialEndedSummary(context.supabase, context.userId);
  });
