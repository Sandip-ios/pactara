import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * After a check-in posts: attach it to the logged workout it came from, so
 * the post shows the workout summary. Runs as the signed-in user (own rows).
 */
export async function linkWorkoutToCheckIns(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string,
  checkInIds: string[],
): Promise<boolean> {
  if (!checkInIds.length) return false;
  const { data: row } = await supabase
    .from("workout_sessions")
    .select("id, check_in_ids, logged_at, workout_id")
    .eq("id", sessionId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!row || !row.logged_at) return false;
  const ids = Array.from(new Set([...(row.check_in_ids ?? []), ...checkInIds]));
  const { error } = await supabase
    .from("workout_sessions")
    .update({ check_in_ids: ids, status: "completed", proof_completed: true })
    .eq("id", sessionId)
    .eq("user_id", userId);
  if (error) {
    console.error("[lifts] link check-in failed", error);
    return false;
  }
  return true;
}

/** Finish means completed even without proof; linking a post alone sets proof_completed. */
export async function saveCompletedLoggedSession(
  supabase: SupabaseClient,
  userId: string,
  sessionId: string | null,
  patch: Record<string, unknown>,
  newSession?: { group_id: string; local_date: string; started_at: string },
): Promise<string | null> {
  if (sessionId) {
    const { error } = await supabase.from("workout_sessions")
      .update({ ...patch, status: "completed" }).eq("id", sessionId).eq("user_id", userId);
    if (error) throw new Error(error.message);
    return sessionId;
  }
  if (!newSession) return null;
  const { data, error } = await supabase.from("workout_sessions")
    .insert({ ...newSession, ...patch, user_id: userId, status: "completed", start_notification_sent: true })
    .select("id").maybeSingle();
  if (error) throw new Error(error.message);
  return data?.id ?? null;
}
