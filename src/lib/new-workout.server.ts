import type { SupabaseClient } from "@supabase/supabase-js";
import type { WorkoutPage } from "@/lib/new-workout.functions";
import { cleanCircuits, type Circuit } from "@/lib/workout-circuit";

type RawItem = { exerciseId: string; sets: number; reps?: string; tip?: string; seconds?: number; restSeconds?: number; circuit?: Circuit };

/** One of the member's own saved workouts, read as the member: every exercise with its name, picture and muscles. */
export async function ownPage(supabase: SupabaseClient, userId: string, id: string): Promise<WorkoutPage | null> {
  const [{ data: wk }, { data: me }] = await Promise.all([
    supabase.from("workouts").select("id, name, exercises, equipment, match_minutes, source_name, source_url").eq("id", id).eq("user_id", userId).maybeSingle(),
    supabase.from("profiles").select("avatar_url, avatar_color").eq("id", userId).maybeSingle(),
  ]);
  if (!wk) return null;
  let avatarUrl: string | null = null;
  const path = (me?.avatar_url as string | null | undefined) ?? null;
  if (path) {
    if (path.startsWith("http")) avatarUrl = path;
    else {
      const { signAvatarThumbs } = await import("@/lib/media-urls");
      avatarUrl = (await signAvatarThumbs(supabase, [path], 96)).get(path) ?? null;
    }
  }
  const items = cleanCircuits((Array.isArray(wk.exercises) ? wk.exercises : []) as RawItem[]);
  const ids = [...new Set(items.map((i) => i.exerciseId))];
  const { data: facts } = ids.length
    ? await supabase.from("exercises").select("id, name, image_start, primary_muscles, muscles_detail").in("id", ids)
    : { data: [] };
  const byId = new Map((facts ?? []).map((e) => [e.id as string, e]));
  return {
    key: wk.id as string,
    workoutId: wk.id as string,
    shareCode: null,
    name: wk.name as string,
    matchMinutes: typeof wk.match_minutes === "number" ? wk.match_minutes : null,
    isMine: true,
    author: { kind: "you", name: "you", avatarUrl, avatarColor: (me?.avatar_color as string | undefined) ?? "#7C3AED" },
    savedWorkoutId: null,
    equipment: wk.equipment === "gym" || wk.equipment === "dumbbells" || wk.equipment === "home" ? wk.equipment : null,
    ...(typeof wk.source_url === "string" && wk.source_url ? { source: { name: (wk.source_name as string | null) ?? null, url: wk.source_url } } : {}),
    exercises: items.map((i) => ({
      exerciseId: i.exerciseId,
      sets: i.sets,
      reps: typeof i.reps === "string" ? i.reps : null,
      seconds: typeof i.seconds === "number" ? i.seconds : null,
      tip: typeof i.tip === "string" ? i.tip : null,
      restSeconds: typeof i.restSeconds === "number" ? i.restSeconds : null,
      ...(i.circuit ? { circuit: i.circuit } : {}),
      name: (byId.get(i.exerciseId)?.name as string | undefined) ?? null,
      imageStart: (byId.get(i.exerciseId)?.image_start as string | null | undefined) ?? null,
      primary: (byId.get(i.exerciseId)?.primary_muscles as string[] | null | undefined) ?? [],
      detail: (byId.get(i.exerciseId)?.muscles_detail as string[] | null | undefined) ?? [],
    })),
  };
}
