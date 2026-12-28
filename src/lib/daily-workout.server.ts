import type { SupabaseClient } from "@supabase/supabase-js";
import { parseFocus, type RecentPart } from "@/lib/daily-workout";
import { loadFirstRound } from "@/lib/quiz/first-round.server";
import { isSplitKey, isSplitPart, type SavedSplit } from "@/lib/training-split";
import type { FocusKey, MatchEquipment, MatchExercise, MatchGoal, MatchLevel, MatchMinutes, MatchSetup } from "@/lib/workout-match";

export type DailyInputs = {
  setup: MatchSetup | null; recent: RecentPart[]; override: FocusKey[] | null; split: SavedSplit | null;
  /** How long today's logged workout took, when there is one. */
  doneMinutes?: number | null;
};

/** A training_splits row in the shape the rules read; null for a row that can't be used. */
export function savedSplitFrom(
  row: { split: string; days: number[] | null; starts_on: string; position?: number | null; last_done_on?: string | null } | null | undefined,
  /** The newest split_workout_logs row: names the workout finished on `last_done_on`. */
  lastLog?: { local_date: string; part: string } | null,
): SavedSplit | null {
  if (!row || !isSplitKey(row.split) || !row.days?.length) return null;
  const lastDoneOn = row.last_done_on ?? null;
  const lastDonePart = lastDoneOn && lastLog?.local_date === lastDoneOn && isSplitPart(lastLog.part) ? lastLog.part : null;
  return { split: row.split, days: row.days, startsOn: row.starts_on, position: row.position ?? 0, lastDoneOn, lastDonePart };
}

/** The member's saved split with the part they really trained last, read from the history. */
export async function loadSavedSplit(db: SupabaseClient, userId: string): Promise<{ saved: SavedSplit | null; error: boolean }> {
  const [row, log] = await Promise.all([
    db.from("training_splits").select("split, days, starts_on, position, last_done_on").eq("user_id", userId).maybeSingle(),
    db.from("split_workout_logs").select("local_date, part").eq("user_id", userId).order("local_date", { ascending: false }).limit(1),
  ]);
  if (row.error) return { saved: null, error: true };
  const saved = savedSplitFrom(row.data, (log.data?.[0] as { local_date: string; part: string } | undefined) ?? null);
  const first = saved ? await loadFirstRound(db, userId, saved) : null;
  return { saved: saved && first ? { ...saved, first } : saved, error: false };
}

function minusDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
}

/** Setup, body parts trained in the last 7 local days, today's swap and the saved training split. */
export async function loadDailyInputs(db: SupabaseClient, userId: string, localDate: string): Promise<DailyInputs> {
  const [setupRes, logsRes, choiceRes, splitRes, doneRes] = await Promise.all([
    db.from("match_setups").select("equipment, level, goal, minutes").eq("user_id", userId).maybeSingle(),
    db.from("workout_set_logs").select("local_date, exercises(parts)").eq("user_id", userId).gte("local_date", minusDays(localDate, 6)).lte("local_date", localDate).limit(1000),
    db.from("daily_workout_choices").select("focus").eq("user_id", userId).eq("local_date", localDate).maybeSingle(),
    loadSavedSplit(db, userId),
    db.from("workout_set_logs").select("workout_sessions(duration_seconds)").eq("user_id", userId).eq("local_date", localDate).order("done_at", { ascending: false }).limit(1),
  ]);
  if (setupRes.error) throw new Error(setupRes.error.message);
  const s = setupRes.data;
  const setup: MatchSetup | null = s
    ? { equipment: (s.equipment ?? []) as MatchEquipment[], level: s.level as MatchLevel, goal: s.goal as MatchGoal, minutes: (s.minutes ?? null) as MatchMinutes | null }
    : null;
  const recent: RecentPart[] = [];
  type Ex = { parts: string[] | null };
  for (const row of (logsRes.data ?? []) as unknown as { local_date: string; exercises: Ex | Ex[] | null }[]) {
    const exs = Array.isArray(row.exercises) ? row.exercises : row.exercises ? [row.exercises] : [];
    for (const ex of exs) for (const part of ex.parts ?? []) recent.push({ part, day: row.local_date });
  }
  const session = (doneRes.data?.[0] as unknown as { workout_sessions?: { duration_seconds?: number | null } | { duration_seconds?: number | null }[] | null } | undefined)?.workout_sessions;
  const seconds = (Array.isArray(session) ? session[0] : session)?.duration_seconds ?? null;
  // A failed split read falls back to the daily workout everyone else gets.
  return {
    setup, recent, override: parseFocus(choiceRes.data?.focus), split: splitRes.saved,
    doneMinutes: seconds && seconds >= 60 ? Math.round(seconds / 60) : null,
  };
}

/** Library-only exercises in the shape the Match engine reads. */
export async function loadMatchLibrary(db: SupabaseClient): Promise<MatchExercise[]> {
  const { data, error } = await db
    .from("exercises")
    .select("id, name, equipment, category, log_type, image_start, image_peak, image_bg, difficulty, variation_group, parts")
    .is("owner_id", null)
    .order("name")
    .range(0, 2999);
  if (error) throw new Error(error.message);
  return (data ?? []).map((e) => ({
    id: e.id,
    name: e.name,
    equipment: e.equipment,
    category: e.category,
    logType: e.log_type,
    difficulty: e.difficulty ?? null,
    variationGroup: e.variation_group ?? null,
    parts: e.parts ?? [],
    custom: false,
    imageStart: e.image_start,
    imagePeak: e.image_peak,
    imageBg: e.image_bg ?? null,
  }));
}
