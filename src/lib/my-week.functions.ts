import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loadMyWeek, reschedulePlanFor, stopWorkoutsFor } from "./my-week.server";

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

/** Training days of the caller's active ready-made plan: only the weekdays change, never the plan or its progress. */
export const rescheduleMyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ days: z.array(z.number().int().min(0).max(6)).min(1).max(7) }).parse(d))
  .handler(({ context, data }) => reschedulePlanFor(context, data.days));
