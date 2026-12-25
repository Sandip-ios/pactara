import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loadMyWeek } from "./my-week.server";

/** The My week page for the member's local date. */
export const getMyWeek = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(({ context, data }) => loadMyWeek(context, data.today));
