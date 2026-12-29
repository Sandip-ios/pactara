import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isShareCode } from "@/lib/workout-share";
import { authorDisplayName } from "@/lib/new-workout-view";
import type { Circuit } from "@/lib/workout-circuit";

export type WorkoutPageExercise = {
  exerciseId: string;
  sets: number;
  reps: string | null;
  seconds: number | null;
  tip: string | null;
  restSeconds: number | null;
  /** The circuit it belongs to; `sets` is then its number of rounds. */
  circuit?: Circuit;
  /** From the server, so a row is right even when the phone's library does not have the exercise yet. */
  name: string | null;
  imageStart: string | null;
  primary: string[];
  detail: string[];
};

export type WorkoutPage = {
  /** Own workout id, or the share code for someone else's. */
  key: string;
  workoutId: string | null;
  shareCode: string | null;
  name: string;
  matchMinutes: number | null;
  isMine: boolean;
  author: { kind: "you" | "member" | "pactara"; name: string; avatarUrl: string | null; avatarColor: string };
  /** Someone else's: the copy already in my workouts. */
  savedWorkoutId: string | null;
  /** Own workouts: gym / dumbbells / home, when set. */
  equipment: "gym" | "dumbbells" | "home" | null;
  /** Imported from an Instagram reel: the "@creator" credit and the reel link. */
  source?: { name: string | null; url: string };
  exercises: WorkoutPageExercise[];
};

/**
 * The new-version workout page. A uuid opens one of my saved workouts (RLS:
 * owner only); a share code opens someone else's through the public share
 * snapshot (exercises and sets only, never weights or history).
 */
export const getWorkoutPage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => ({ id: String(input?.id ?? "") }))
  .handler(async ({ context, data }): Promise<WorkoutPage | null> => {
    const { supabase, userId } = context;
    const { ownPage } = await import("@/lib/new-workout.server");
    if (isShareCode(data.id)) {
      const { loadSharedWorkout } = await import("@/lib/shared-workouts.server");
      const found = await loadSharedWorkout(data.id, userId);
      if (!found) return null;
      const isMine = found.ownerId === userId;
      if (isMine && found.workoutId) {
        const { data: still } = await supabase.from("workouts").select("id").eq("id", found.workoutId).eq("user_id", userId).maybeSingle();
        if (still?.id) return ownPage(supabase as SupabaseClient, userId, still.id as string);
      }
      const { data: saved } = await supabase.from("workouts").select("id").eq("user_id", userId).eq("source_share_code", data.id).limit(1).maybeSingle();
      const w = found.workout;
      return {
        key: data.id,
        workoutId: null,
        shareCode: data.id,
        name: w.name,
        matchMinutes: null,
        isMine,
        author: found.pactara
          ? { kind: "pactara", name: "Pactara", avatarUrl: null, avatarColor: "#7C3AED" }
          : { kind: isMine ? "you" : "member", name: isMine ? "you" : found.owner ? authorDisplayName(found.owner) : w.ownerFirstName ?? "Someone", avatarUrl: w.ownerAvatarUrl, avatarColor: w.ownerAvatarColor },
        savedWorkoutId: (saved?.id as string | undefined) ?? null,
        equipment: null,
        exercises: w.exercises.map((e) => ({
          exerciseId: e.exerciseId,
          sets: e.sets,
          reps: e.reps ?? null,
          seconds: e.secondsTarget ?? null,
          tip: e.tip ?? null,
          restSeconds: e.restSeconds ?? null,
          ...(e.circuit ? { circuit: e.circuit } : {}),
          name: e.name,
          imageStart: e.imageStart,
          primary: e.primary,
          detail: e.detail ?? [],
        })),
      };
    }
    if (!/^[0-9a-f-]{36}$/i.test(data.id)) return null;
    return ownPage(supabase as SupabaseClient, userId, data.id);
  });

/**
 * The exercises of a workout the member is about to start, all of them ones
 * they may log: someone else's shared workout (by code) or one added from a
 * post holds its author's own exercises, and the member gets their own copy.
 * Only the server's stored workout decides what is copied. Null when there is
 * nothing to copy from.
 */
export const claimWorkoutExercises = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { id: string }) => ({ id: String(input?.id ?? "") }))
  .handler(async ({ context, data }) => {
    const supabase = context.supabase as SupabaseClient;
    const { adoptPostExercises, copyAuthorExercises } = await import("@/lib/own-exercises.server");
    if (isShareCode(data.id)) {
      const { loadSharedWorkout } = await import("@/lib/shared-workouts.server");
      const { itemsFromSnapshot } = await import("@/lib/workout-share");
      const found = await loadSharedWorkout(data.id);
      if (!found || found.missing) return null;
      return (await copyAuthorExercises(supabase, context.userId, found.ownerId, itemsFromSnapshot(found.workout.exercises))).items;
    }
    if (!/^[0-9a-f-]{36}$/i.test(data.id)) return null;
    return adoptPostExercises(supabase, context.userId, data.id);
  });
