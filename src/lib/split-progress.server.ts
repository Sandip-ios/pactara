import type { SupabaseClient } from "@supabase/supabase-js";
import { parseFocus } from "@/lib/daily-workout";
import { savedSplitFrom } from "@/lib/daily-workout.server";
import { localDateIn } from "@/lib/streak-rules";
import { advanceSplit, partForDate } from "@/lib/training-split";
import { SPLIT_PART_FOCUS } from "@/lib/workout-match";

/**
 * A finished workout (logger) or a check-in on a training day moves the
 * member's split on by one, once per local day. An active ready-made plan wins
 * over the split, and a day swapped to another body part doesn't move it.
 * Never throws: the check-in or workout it follows is already saved.
 */
export async function advanceSplitFor(db: SupabaseClient, userId: string, localDate?: string | null): Promise<boolean> {
  try {
    const { data: row, error } = await db.from("training_splits").select("split, days, starts_on, position, last_done_on").eq("user_id", userId).maybeSingle();
    if (error || !row) return false;
    const saved = savedSplitFrom(row);
    if (!saved) return false;
    let date = localDate ?? null;
    if (!date) {
      const { data: profile } = await db.from("profiles").select("timezone").eq("id", userId).maybeSingle();
      date = localDateIn((profile?.timezone as string | null | undefined) || "UTC");
    }
    const today = partForDate(saved, date);
    if (!today || today.rest || saved.lastDoneOn === date) return false;
    const [plan, choice] = await Promise.all([
      db.from("user_plans").select("id").eq("user_id", userId).eq("status", "active").limit(1),
      db.from("daily_workout_choices").select("focus").eq("user_id", userId).eq("local_date", date).maybeSingle(),
    ]);
    if (plan.error || plan.data?.length) return false;
    const swap = parseFocus(choice.data?.focus);
    if (swap && swap.join(",") !== SPLIT_PART_FOCUS[today.part].join(",")) return false;
    const next = advanceSplit(saved, date);
    if (!next) return false;
    // Guarded on the row we read, so two saves on the same day move it once.
    let q = db.from("training_splits").update({ position: next.position, last_done_on: next.lastDoneOn, updated_at: new Date().toISOString() })
      .eq("user_id", userId).eq("position", saved.position ?? 0);
    q = saved.lastDoneOn ? q.eq("last_done_on", saved.lastDoneOn) : q.is("last_done_on", null);
    const { data: moved, error: updateError } = await q.select("user_id");
    return !updateError && (moved?.length ?? 0) > 0;
  } catch (err) {
    console.error("[split] advance failed", err);
    return false;
  }
}
