import type { SupabaseClient } from "@supabase/supabase-js";
import type { TemplateItem } from "@/lib/workout-share";
import { cleanCircuits, readCircuit } from "@/lib/workout-circuit";

/**
 * A member's own exercises, created for them by an import or a copied
 * workout. Written with the member's own client, so the rules on `exercises`
 * decide. Each one gets an id worked out from member + name + log type: two
 * quick taps write the same row, never a duplicate.
 */
export type OwnExercise = {
  name: string;
  log_type: string;
  equipment: string;
  primary_muscles: string[];
  secondary_muscles?: string[];
  muscles_detail?: string[] | null;
  category?: string;
};

const nameKey = (name: string) => name.trim().toLowerCase();
const sameKey = (e: { name: string; log_type: string }) => `${e.log_type}|${nameKey(e.name)}`;

async function stableId(userId: string, key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${userId}|${key}`)));
  const hex = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `custom-${hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5")}`;
}

/** The member's exercise id for each wanted one, in order. One they already have (same name, same log type) is reused; `anyLogType` also accepts the other type. */
export async function ensureOwnExercises(supabase: SupabaseClient, userId: string, wanted: readonly OwnExercise[], anyLogType = false): Promise<{ ids: string[]; created: string[] }> {
  if (!wanted.length) return { ids: [], created: [] };
  const mine = await supabase.from("exercises").select("id, name, log_type").eq("owner_id", userId).order("created_at").limit(1000);
  if (mine.error) throw new Error(mine.error.message);
  const have = new Map<string, string>();
  const byName = new Map<string, string>();
  const know = (e: { id: string; name: string; log_type: string }) => {
    if (!have.has(sameKey(e))) have.set(sameKey(e), e.id);
    if (!byName.has(nameKey(e.name))) byName.set(nameKey(e.name), e.id);
  };
  for (const e of (mine.data ?? []) as { id: string; name: string; log_type: string }[]) know(e);
  const find = (e: OwnExercise) => have.get(sameKey(e)) ?? (anyLogType ? byName.get(nameKey(e.name)) : undefined);

  const missing = [...new Map(wanted.filter((e) => !find(e)).map((e) => [sameKey(e), e])).values()];
  const created: string[] = [];
  if (missing.length) {
    const row = (e: OwnExercise) => ({
      name: e.name.trim(),
      log_type: e.log_type,
      equipment: e.equipment,
      primary_muscles: e.primary_muscles,
      ...(e.secondary_muscles ? { secondary_muscles: e.secondary_muscles } : {}),
      ...(e.muscles_detail ? { muscles_detail: e.muscles_detail } : {}),
      ...(e.category ? { category: e.category } : {}),
      owner_id: userId,
      source: "custom",
    });
    const rows = await Promise.all(missing.map(async (e) => ({ id: await stableId(userId, sameKey(e)), ...row(e) })));
    const made = await supabase.from("exercises").upsert(rows, { onConflict: "id", ignoreDuplicates: true }).select("id");
    if (made.error) throw new Error(made.error.message);
    created.push(...(made.data ?? []).map((m) => m.id as string));
    const now = await supabase.from("exercises").select("id, name, log_type").eq("owner_id", userId).in("id", rows.map((r) => r.id));
    if (now.error) throw new Error(now.error.message);
    for (const e of (now.data ?? []) as { id: string; name: string; log_type: string }[]) know(e);
    // The id was taken by something else (an exercise renamed since): that one gets an ordinary new id.
    const left = missing.filter((e) => !find(e));
    if (left.length) {
      const extra = await supabase.from("exercises").insert(left.map(row)).select("id, name, log_type");
      if (extra.error) {
        await dropUnusedExercises(supabase, userId, created);
        throw new Error(extra.error.message);
      }
      for (const e of (extra.data ?? []) as { id: string; name: string; log_type: string }[]) {
        know(e);
        created.push(e.id);
      }
    }
  }
  const ids = wanted.map((e) => find(e));
  if (ids.some((id) => !id)) {
    await dropUnusedExercises(supabase, userId, created);
    throw new Error("Could not save every exercise");
  }
  return { ids: ids as string[], created };
}

/** Takes back exercises a failed save created, unless a workout or a logged set uses them by now. */
export async function dropUnusedExercises(supabase: SupabaseClient, userId: string, ids: readonly string[]): Promise<void> {
  if (!ids.length) return;
  const [workouts, logs] = await Promise.all([
    supabase.from("workouts").select("exercises").eq("user_id", userId),
    supabase.from("workout_set_logs").select("exercise_id").eq("user_id", userId).in("exercise_id", [...ids]),
  ]);
  // Not knowing what uses them, they stay: a leftover is better than a broken workout.
  if (workouts.error || logs.error) return;
  const used = new Set([
    ...(workouts.data ?? []).flatMap((w) => (Array.isArray(w.exercises) ? (w.exercises as { exerciseId?: string }[]).map((i) => i.exerciseId) : [])),
    ...(logs.data ?? []).map((l) => l.exercise_id as string),
  ]);
  const unused = ids.filter((id) => !used.has(id));
  if (unused.length) await supabase.from("exercises").delete().eq("owner_id", userId).in("id", unused);
}

/**
 * Someone's workout with exercises this member may use: library ones stay,
 * the author's own ones become the member's. `items` must come from the
 * author's stored workout, never from the client. Refuses the whole list when
 * one exercise is gone or belongs to anybody else.
 */
export async function copyAuthorExercises(supabase: SupabaseClient, userId: string, authorId: string, items: readonly TemplateItem[]): Promise<{ items: TemplateItem[]; created: string[] }> {
  const ids = [...new Set(items.map((i) => i.exerciseId))];
  if (!ids.length) throw new Error("Nothing to save");
  // Read on the server: members cannot read each other's exercises.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("exercises").select("id, name, log_type, equipment, category, primary_muscles, secondary_muscles, muscles_detail, owner_id").in("id", ids);
  if (error) throw new Error(error.message);
  const found = new Map((data ?? []).map((e) => [e.id, e]));
  const theirs = [];
  for (const id of ids) {
    const e = found.get(id);
    if (!e || (e.owner_id && e.owner_id !== userId && e.owner_id !== authorId)) throw new Error("An exercise in this workout can't be copied");
    if (e.owner_id && e.owner_id !== userId) theirs.push(e);
  }
  const own = await ensureOwnExercises(supabase, userId, theirs.map(({ id: _id, owner_id: _owner, ...e }) => e));
  const mine = new Map(theirs.map((e, i) => [e.id, own.ids[i] ?? e.id]));
  return { items: items.map((i) => ({ ...i, exerciseId: mine.get(i.exerciseId) ?? i.exerciseId })), created: own.created };
}

type PostMove = { exerciseId?: string; restSeconds?: number; circuit?: unknown };

/**
 * A workout added from a post is written by the database with the author's
 * exercise ids. This gives the member their own copies, and keeps the
 * author's rest and circuits. Null when the workout did not come from a visible post.
 */
export async function adoptPostExercises(supabase: SupabaseClient, userId: string, workoutId: string): Promise<TemplateItem[] | null> {
  const { data: wk } = await supabase.from("workouts").select("exercises, source_post_id").eq("id", workoutId).eq("user_id", userId).maybeSingle();
  if (!wk?.source_post_id) return null;
  const { data: visible } = await supabase.rpc("can_see_social_post", { _post_id: wk.source_post_id, _viewer: userId });
  if (!visible) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: post } = await supabaseAdmin.from("social_posts").select("user_id, workout").eq("id", wk.source_post_id).maybeSingle();
  if (!post) return null;
  const moves = ((post.workout as { moves?: PostMove[] } | null)?.moves ?? []) as PostMove[];
  const rest = new Map(moves.map((m) => [m.exerciseId, m.restSeconds]));
  const items = (Array.isArray(wk.exercises) ? wk.exercises : []) as TemplateItem[];
  // Only what is really in that post is copied; anything else in the row is left as it is.
  const fromPost = items.filter((i) => rest.has(i.exerciseId));
  if (!fromPost.length) return null;
  const copied = await copyAuthorExercises(supabase, userId, post.user_id, fromPost);
  let at = 0;
  let from = 0;
  const next = cleanCircuits(items.map((i) => {
    if (!rest.has(i.exerciseId)) return i;
    const own = copied.items[at++] ?? i;
    const n = moves.findIndex((m, k) => k >= from && m.exerciseId === i.exerciseId);
    const move = moves[n];
    if (move) from = n + 1;
    const circuit = readCircuit(move?.circuit);
    if (circuit) return { ...own, restSeconds: move?.restSeconds ?? 0, circuit };
    const seconds = rest.get(i.exerciseId);
    return seconds ? { ...own, restSeconds: seconds } : own;
  }));
  if (JSON.stringify(next) === JSON.stringify(items)) return next;
  const { error } = await supabase.from("workouts").update({ exercises: next as never }).eq("id", workoutId).eq("user_id", userId);
  if (error) {
    await dropUnusedExercises(supabase, userId, copied.created);
    throw new Error(error.message);
  }
  return next;
}
