import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { MatchEquipment, MatchGoal, MatchHistoryEntry, MatchLevel, MatchMinutes, MatchSetup } from "@/lib/workout-match";

const equipment = z.array(z.enum(["gym", "dumbbells", "kettlebells", "bands", "bodyweight"])).max(5);
const level = z.enum(["beginner", "intermediate", "advanced"]);
const goal = z.enum(["muscle", "strength", "fat", "active"]);
const minutes = z.union([z.literal(20), z.literal(30), z.literal(45), z.literal(60)]);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** The member's Workout Match setup, or null before the first setup. */
export const getMatchSetup = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MatchSetup | null> => {
    const { data, error } = await context.supabase.from("match_setups").select("equipment, level, goal, minutes").eq("user_id", context.userId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    return { equipment: (data.equipment ?? []) as MatchEquipment[], level: data.level as MatchLevel, goal: data.goal as MatchGoal, minutes: (data.minutes ?? null) as MatchMinutes | null };
  });

export const saveMatchSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ equipment, level, goal, minutes: minutes.nullable() }).parse(d))
  .handler(async ({ context, data }): Promise<MatchSetup> => {
    const now = new Date().toISOString();
    const { error } = await context.supabase
      .from("match_setups")
      .upsert({ user_id: context.userId, equipment: data.equipment, level: data.level, goal: data.goal, minutes: data.minutes, updated_at: now }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
    return data;
  });

/** The last 30 days of shown/matched/skipped/started workouts, for rotation and the repeat pill. */
export const getMatchHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MatchHistoryEntry[]> => {
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString();
    const { data, error } = await context.supabase.from("match_history").select("signature, action, day").eq("user_id", context.userId).gte("created_at", since).order("created_at", { ascending: false }).limit(1000);
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({ signature: r.signature, action: r.action, day: r.day }));
  });

export const recordMatchEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({
      day,
      focus: z.array(z.string().max(20)).max(14),
      signatures: z.array(z.string().min(1).max(2000)).min(1).max(12),
      action: z.enum(["shown", "match", "skip", "start", "save"]),
      workoutId: z.string().uuid().nullable().optional(),
    }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const rows = data.signatures.map((signature) => ({ user_id: context.userId, day: data.day, focus: data.focus, signature, action: data.action, workout_id: data.workoutId ?? null }));
    const { error } = await context.supabase.from("match_history").insert(rows);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
