import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loadMyWeek, stopWorkoutsFor } from "./my-week.server";

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** One week of the Your week page for the member's local date; `week` is any date in the week to show. */
export const getMyWeek = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ today: date, week: date.optional() }).parse(d))
  .handler(({ context, data }) => loadMyWeek(context, data.today, data.week ?? null));

/** Stop workouts: removes the caller's split and ends their active ready-made plan; history stays. */
export const stopMyWorkouts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => stopWorkoutsFor(context));
