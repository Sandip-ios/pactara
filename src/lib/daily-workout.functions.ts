import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isFocusKey } from "@/lib/workout-match";
import { loadDailyInputs, type DailyInputs } from "./daily-workout.server";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** What today's pick depends on, for the member's local date. */
export const getDailyWorkoutInputs = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ today: day }).parse(d))
  .handler(async ({ context, data }): Promise<DailyInputs> => loadDailyInputs(context.supabase, context.userId, data.today));

/** "Training something else today?": keeps the swap for this local day. */
export const setDailyWorkoutFocus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ today: day, focus: z.array(z.string().refine(isFocusKey)).min(1).max(2) }).parse(d))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("daily_workout_choices")
      .upsert({ user_id: context.userId, local_date: data.today, focus: data.focus.join(","), updated_at: new Date().toISOString() }, { onConflict: "user_id,local_date" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });
