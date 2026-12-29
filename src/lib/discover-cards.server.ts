import type { SupabaseClient } from "@supabase/supabase-js";
import { toCard, type FeedRow, type ExerciseFacts } from "./discover-workouts";
import { itemSeconds } from "./workout-dose";
import { withSourceCircuits, withSourceRest, type TemplateItem } from "./workout-share";

const COLUMNS = "id,name,primary_muscles,equipment,image_start,image_bg,parts,owner_id";
const BATCH = 200;

export async function loadDiscoverCards(supabase: SupabaseClient) {
  const { data: rows, error } = await supabase.rpc("discover_workout_feed");
  if (error) throw new Error(error.message);
  let feed = ((rows ?? []) as unknown as FeedRow[]).map((r) => ({ ...r, exercises: Array.isArray(r.exercises) ? r.exercises : [] }));
  const ids = [
    ...new Set(
      feed.flatMap((r) => [...r.exercises, ...(Array.isArray(r.my_copy_exercises) ? r.my_copy_exercises : [])].map((i) => i.exerciseId)),
    ),
  ];
  const facts = new Map<string, ExerciseFacts>();
  for (let i = 0; i < ids.length; i += 300) {
    const { data: ex, error: exError } = await supabase
      .from("exercises")
      .select("id,name,primary_muscles,equipment,image_start,image_bg,parts")
      .in("id", ids.slice(i, i + 300));
    if (exError) throw new Error(exError.message);
    for (const e of ex ?? []) facts.set(e.id, factsOf(e));
  }
  feed = await withAuthorDetails(feed, facts);
  return feed.map((r) => toCard(r, facts));
}

type ExerciseRow = { id: string; name: string; primary_muscles: string[] | null; equipment: string; image_start: string | null; image_bg: string | null; parts: string[] | null };
const factsOf = (e: ExerciseRow): ExerciseFacts => ({
  name: e.name,
  primary: e.primary_muscles ?? [],
  equipment: e.equipment,
  imageStart: e.image_start,
  imageBg: e.image_bg,
  parts: e.parts ?? [],
});

/**
 * What a listed workout needs beyond its snapshot: its author's own exercises
 * (the viewer can't read those, and a card must count them) and, for a
 * workout done for time, its rest. Only for rows the feed already lists.
 */
async function withAuthorDetails<T extends Pick<FeedRow, "code" | "exercises">>(feed: T[], facts: Map<string, ExerciseFacts>): Promise<T[]> {
  const timed = (r: T) => r.exercises.length > 0 && r.exercises.every((i) => itemSeconds({ reps: i.reps, seconds: i.secondsTarget }) != null);
  const incomplete = (r: T) => r.exercises.some((i) => !facts.has(i.exerciseId));
  const wanted = new Set(feed.filter((r) => timed(r) || incomplete(r)).map((r) => r.code));
  // The listing is also written without its circuits, so any member's workout of 2 or more exercises may have one.
  const codes = feed.filter((r) => wanted.has(r.code) || r.exercises.length > 1).map((r) => r.code);
  if (!codes.length) return feed;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const rows = new Map<string, { owner: string; source: TemplateItem[] }>();
  for (let i = 0; i < codes.length; i += BATCH) {
    const { data: shares } = await supabaseAdmin.from("shared_workouts").select("code, owner_id, workout_id").in("code", codes.slice(i, i + BATCH));
    const ids = (shares ?? []).flatMap((s) => (s.workout_id && wanted.has(s.code) ? [s.workout_id] : []));
    const others = (shares ?? []).flatMap((s) => (s.workout_id && !wanted.has(s.code) ? [s.workout_id] : []));
    const [all, circuits] = await Promise.all([
      ids.length ? supabaseAdmin.from("workouts").select("id, exercises").in("id", ids) : { data: [] },
      others.length ? supabaseAdmin.from("workouts").select("id, exercises").in("id", others).filter("exercises", "cs", '[{"circuit":{}}]') : { data: [] },
    ]);
    const items = new Map([...(all.data ?? []), ...(circuits.data ?? [])].map((w) => [w.id, (Array.isArray(w.exercises) ? w.exercises : []) as TemplateItem[]]));
    for (const s of shares ?? []) rows.set(s.code, { owner: s.owner_id, source: items.get(s.workout_id ?? "") ?? [] });
  }
  // An exercise is shown only in a workout of the member it belongs to.
  const authorOf = new Map(feed.flatMap((r) => r.exercises.filter((i) => !facts.has(i.exerciseId)).map((i) => [i.exerciseId, rows.get(r.code)?.owner] as const)));
  const unknown = [...authorOf.keys()];
  for (let i = 0; i < unknown.length; i += BATCH) {
    const { data: own } = await supabaseAdmin.from("exercises").select(COLUMNS).in("id", unknown.slice(i, i + BATCH));
    for (const e of own ?? []) if (e.owner_id && e.owner_id === authorOf.get(e.id)) facts.set(e.id, factsOf(e));
  }
  return feed.map((r) => {
    const source = rows.get(r.code)?.source ?? [];
    const exercises = withSourceCircuits(r.exercises, source);
    return timed(r) ? { ...r, exercises: withSourceRest(exercises, source) } : exercises === r.exercises ? r : { ...r, exercises };
  });
}
