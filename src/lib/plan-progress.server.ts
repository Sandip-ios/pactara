import type { SupabaseClient } from "@supabase/supabase-js";
import { type PlanDayResult } from "@/lib/workout-plans";

export type PlanDayInput = { userPlanId: string; week: number; day: number };

/** Both finish and check-in use one atomic, owner-scoped completion action.
 * Existing days attach new crew copies and return their original result without
 * advancing again. Completion logs remain after a post is deleted.
 */
export async function completePlanDay(
  supabase: SupabaseClient,
  input: PlanDayInput,
  checkInIds: string[] = [],
  sessionId: string | null = null,
): Promise<PlanDayResult | null> {
  const { data, error } = await supabase.rpc("complete_plan_day", {
    _user_plan_id: input.userPlanId,
    _week: input.week,
    _day: input.day,
    _session_id: sessionId,
    _check_in_ids: checkInIds,
  });
  if (error) throw new Error(error.message);
  return data as PlanDayResult | null;
}

/** Optional check-in: attach an already finished day, or count it if finish failed. */
export async function logPlanWorkout(
  supabase: SupabaseClient,
  _userId: string,
  input: PlanDayInput,
  checkInIds: string[],
  _today?: string,
  _timezone: string = "UTC",
): Promise<PlanDayResult | null> {
  return completePlanDay(supabase, input, checkInIds);
}

/** Plan tags for feed check-ins (only for crews the viewer belongs to). */
export async function planTagsForCheckIns(
  supabase: SupabaseClient,
  checkInIds: string[],
): Promise<Map<string, { name: string; slug: string; week: number; day: number }>> {
  const out = new Map<string, { name: string; slug: string; week: number; day: number }>();
  if (checkInIds.length === 0) return out;
  const { data, error } = await supabase.rpc("plan_tags_for_check_ins", { _check_in_ids: checkInIds });
  if (error) {
    console.error("[plans] plan tags failed", error);
    return out;
  }
  for (const r of (data ?? []) as { check_in_id: string; plan_name: string; plan_slug: string; week: number; day_number: number }[]) {
    out.set(r.check_in_id, { name: r.plan_name, slug: r.plan_slug, week: r.week, day: r.day_number });
  }
  return out;
}
