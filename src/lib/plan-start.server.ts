import type { SupabaseClient } from "@supabase/supabase-js";
import { planStartAction, type UserPlanRow } from "@/lib/workout-plans";

type Ctx = { supabase: SupabaseClient; userId: string };

/**
 * Start (or switch to) a plan: the one code path behind the plan page's start
 * button and the plan setup. One active plan per person: the current one is
 * stopped with its progress kept, and a stopped run of the chosen plan resumes.
 * Starting is free for signed-in members; no trial or subscription is required.
 */
export async function startPlanFor(ctx: Ctx, planId: string, fresh: boolean): Promise<{ userPlanId: string }> {
  const { supabase, userId } = ctx;
  const { data: plan } = await supabase.from("plans").select("id").eq("id", planId).eq("is_published", true).maybeSingle();
  if (!plan) throw new Error("That plan isn't available.");
  const { data: rows, error } = await supabase
    .from("user_plans")
    .select("id, plan_id, status, updated_at")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
  // "Start over from week 1" starts a fresh run; the left one keeps its history.
  const action = planStartAction(
    (rows ?? []).map((r) => ({ id: r.id, planId: r.plan_id, status: r.status as UserPlanRow["status"], updatedAt: r.updated_at })),
    planId,
    { fresh },
  );
  if (action.stopIds.length) {
    const { error: stopErr } = await supabase.from("user_plans").update({ status: "stopped", updated_at: new Date().toISOString() }).in("id", action.stopIds);
    if (stopErr) throw new Error(stopErr.message);
  }
  if (action.alreadyActiveId) return { userPlanId: action.alreadyActiveId };
  if (action.resumeId) {
    const { error: resumeErr } = await supabase.from("user_plans").update({ status: "active", updated_at: new Date().toISOString() }).eq("id", action.resumeId);
    if (resumeErr) throw new Error(resumeErr.message);
    return { userPlanId: action.resumeId };
  }
  const { data: created, error: insErr } = await supabase
    .from("user_plans")
    .insert({ user_id: userId, plan_id: planId })
    .select("id")
    .single();
  if (insErr) throw new Error(insErr.message);
  return { userPlanId: created.id };
}

/**
 * Leave a plan: it stops being active (no plan card, no plan tag on new
 * check-ins). Progress, logged workouts and past posts' plan chips stay.
 */
export async function leavePlanFor(ctx: Ctx, userPlanId: string): Promise<{ ok: true }> {
  const { error } = await ctx.supabase
    .from("user_plans")
    .update({ status: "stopped", updated_at: new Date().toISOString() })
    .eq("id", userPlanId)
    .eq("user_id", ctx.userId)
    .eq("status", "active");
  if (error) throw new Error(error.message);
  return { ok: true };
}

/** Start date and training days of a run (also clears a pause, since you just chose to go). */
export async function setPlanScheduleFor(ctx: Ctx, input: { userPlanId: string; trainingDays: number[]; startsOn?: string | undefined }): Promise<{ ok: true }> {
  const patch: { training_days: number[]; updated_at: string; starts_on?: string; paused_at?: null } = {
    training_days: [...new Set(input.trainingDays)].sort(),
    updated_at: new Date().toISOString(),
  };
  if (input.startsOn) {
    patch.starts_on = input.startsOn;
    patch.paused_at = null;
  }
  const { error } = await ctx.supabase.from("user_plans").update(patch).eq("id", input.userPlanId).eq("user_id", ctx.userId);
  if (error) throw new Error(error.message);
  return { ok: true };
}
