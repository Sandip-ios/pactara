import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** The signed-in member's personal ("Just me") streak, for members with no crew. */
export const getPersonalStreak = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const supabase = context.supabase as unknown as SupabaseClient;
    const { soloCheckInDates } = await import("./personal-streak.server");
    const { personalStreak } = await import("./personal-streak");
    const { localDateIn } = await import("./streak-rules");
    const [{ data: prof }, dates] = await Promise.all([
      supabase.from("profiles").select("timezone").eq("id", context.userId).maybeSingle(),
      soloCheckInDates(supabase, context.userId),
    ]);
    const today = localDateIn((prof?.timezone as string | null) || "UTC");
    return { streak: personalStreak(dates, today), checkedInToday: dates.includes(today) };
  });
