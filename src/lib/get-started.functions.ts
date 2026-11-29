import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loadGetStarted, updateGetStarted } from "./get-started.server";

export const getGetStarted = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ mealsOn: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => loadGetStarted(context, data.mealsOn));

export const setGetStarted = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ action: z.enum(["how-done", "hide", "unhide", "all-done-shown"]) }).parse(d))
  .handler(async ({ data, context }) => updateGetStarted(context, data.action));
