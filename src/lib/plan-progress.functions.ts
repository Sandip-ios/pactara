import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** A saved, finished workout counts even when the member skips posting proof. */
export const completePlanDayFromWorkout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { userPlanId: string; week: number; day: number; sessionId: string }) =>
    z.object({ userPlanId: z.string().uuid(), week: z.number().int().positive(), day: z.number().int().positive(), sessionId: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    const { completePlanDay } = await import("./plan-progress.server");
    return completePlanDay(context.supabase, data, [], data.sessionId);
  });
