import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const input = z.object({
  groupId: z.string().trim().min(1).max(64),
  via: z.string().max(60).optional(),
  from: z.string().max(60).optional(),
});

/**
 * Public: the invite page opens signed out. Returns only what that page shows
 * (see `crew-invite-page.ts` for the privacy rules), never emails or ids of members.
 */
export const getCrewInvitePage = createServerFn({ method: "GET" })
  .inputValidator((v) => input.parse(v))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { loadCrewInvitePage } = await import("./crew-invite-page.server");
    return loadCrewInvitePage(supabaseAdmin, data);
  });
