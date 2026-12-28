import type { SupabaseClient } from "@supabase/supabase-js";
import type { FirstRound, SavedSplit } from "@/lib/training-split";
import { firstRoundApplies, type StoredWorkouts } from "./saved-plan";

/** The workouts saved from the public quiz, while they still belong to this split. Null for everyone else. */
export async function loadFirstRound(db: SupabaseClient, userId: string, saved: SavedSplit): Promise<FirstRound | null> {
  const { data: q, error } = await db.from("quiz_plans").select("workouts, started_on, started_at").eq("user_id", userId)
    .not("started_at", "is", null).not("workouts", "is", null).order("started_at", { ascending: false }).limit(1).maybeSingle();
  if (error || !q) return null;
  const [setup, logs] = await Promise.all([
    db.from("match_setups").select("equipment, level, goal, minutes").eq("user_id", userId).maybeSingle(),
    db.from("split_workout_logs").select("local_date").eq("user_id", userId).gte("created_at", q.started_at as string).order("local_date").limit(8),
  ]);
  const w = q.workouts as unknown as StoredWorkouts;
  if (!firstRoundApplies(w, q.started_on as string, saved, setup.data as Parameters<typeof firstRoundApplies>[3])) return null;
  return { days: w.days, done: logs.data?.length ?? 0 };
}
