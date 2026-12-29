import { useEffect, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { getLiftHistory, getMyWorkouts } from "@/lib/lifts.functions";
import type { Equipment, LogType } from "@/lib/lift-rules";
import { saveDeviceLibrary } from "@/lib/exercise-library-device";

/** A RepDB library exercise, or one a member created (custom). */
export type LibraryExercise = {
  id: string;
  name: string;
  primary: string[];
  /** Detailed muscle tags (new version chips), primary first; empty when untagged. */
  detail: string[];
  secondary: string[];
  equipment: Equipment;
  category: string;
  logType: LogType;
  imageStart: string | null;
  imagePeak: string | null;
  /** Background color behind the drawing. */
  imageBg: string | null;
  custom: boolean;
  /** RepDB difficulty (beginner / intermediate / advanced); null for your own exercises. */
  difficulty: string | null;
  /** RepDB family of versions of the same move, used to find an easier one. */
  variationGroup: string | null;
  /** Every part it trains (muscle-parts.ts); empty when untagged. */
  parts: string[];
};

export async function fetchExerciseLibrary(): Promise<LibraryExercise[]> {
  const { data, error } = await supabase
    .from("exercises")
    .select("id, name, primary_muscles, secondary_muscles, equipment, category, log_type, image_start, image_peak, image_bg, owner_id, difficulty, variation_group, muscles_detail, parts")
    .order("name")
    .range(0, 2999);
  if (error) throw new Error(error.message);
  const items: LibraryExercise[] = (data ?? []).map((e) => ({
    id: e.id,
    name: e.name,
    primary: e.primary_muscles ?? [],
    detail: e.muscles_detail ?? [],
    secondary: e.secondary_muscles ?? [],
    equipment: e.equipment as Equipment,
    category: e.category,
    logType: e.log_type as LogType,
    imageStart: e.image_start,
    imagePeak: e.image_peak,
    imageBg: e.image_bg ?? null,
    custom: !!e.owner_id,
    difficulty: e.difficulty ?? null,
    variationGroup: e.variation_group ?? null,
    parts: e.parts ?? [],
  }));
  // Kept on the device (per account), so the next launch has it before the network answers.
  void supabase.auth.getSession().then(({ data: auth }) => {
    const userId = auth.session?.user.id;
    if (userId) saveDeviceLibrary(userId, items);
  });
  return items;
}

export const EXERCISE_LIBRARY_KEY = ["exercise-library"] as const;

export const exerciseLibraryQuery = { queryKey: EXERCISE_LIBRARY_KEY, queryFn: fetchExerciseLibrary, staleTime: 60 * 60_000 };

export function useExerciseLibrary() {
  return useQuery(exerciseLibraryQuery);
}

export function useExerciseMap() {
  const q = useExerciseLibrary();
  const map = new Map((q.data ?? []).map((e) => [e.id, e]));
  return { ...q, map };
}

/**
 * Fetches the library again now, whether or not a screen is using it, and with
 * it the copy on the device. For after anything that can create exercises. A
 * fetch already on its way may have started before the save, so it is dropped
 * first. Fails at once when offline.
 */
export async function refreshExerciseLibrary(qc: QueryClient): Promise<LibraryExercise[]> {
  await qc.cancelQueries({ queryKey: EXERCISE_LIBRARY_KEY, exact: true });
  return qc.fetchQuery({ ...exerciseLibraryQuery, staleTime: 0, networkMode: "always" });
}

/** The same in the background: a failure is left for the next refresh. */
export const refreshLibrarySoon = (qc: QueryClient) => refreshExerciseLibrary(qc).then(() => undefined, () => undefined);

/** The library with every one of these exercises in it, when they exist: a copy that lacks one is fetched again. Throws when that fails. */
export async function libraryCovering(qc: QueryClient, ids: readonly string[]): Promise<LibraryExercise[]> {
  const cached = qc.getQueryData<LibraryExercise[]>(EXERCISE_LIBRARY_KEY);
  const have = new Set(cached?.map((e) => e.id));
  return cached && ids.every((id) => have.has(id)) ? cached : refreshExerciseLibrary(qc);
}

const lookedFor = new Set<string>();
/** On a screen that shows these exercises: brings an out-of-date library up to date, once per missing exercise. True while it does. */
export function useLibraryCovering(ids: readonly string[]): boolean {
  const qc = useQueryClient();
  const { data } = useExerciseLibrary();
  const [busy, setBusy] = useState(false);
  const have = new Set(data?.map((e) => e.id));
  const missing = data ? ids.filter((id) => !have.has(id) && !lookedFor.has(id)).join("|") : "";
  useEffect(() => {
    if (!missing) return;
    const wanted = missing.split("|");
    for (const id of wanted) lookedFor.add(id);
    setBusy(true);
    refreshExerciseLibrary(qc)
      .catch(() => { for (const id of wanted) lookedFor.delete(id); })
      .finally(() => setBusy(false));
  }, [missing, qc]);
  return busy || missing !== "";
}

export type ExerciseDetail = { instructions: string[]; tips: string[]; description: string | null };

export async function fetchExerciseDetail(id: string): Promise<ExerciseDetail> {
  const { data } = await supabase.from("exercises").select("instructions, tips, description").eq("id", id).maybeSingle();
  return { instructions: data?.instructions ?? [], tips: data?.tips ?? [], description: data?.description ?? null };
}

/** Steps, tips and the plain description for the How to page. */
export function useExerciseDetail(id: string | null) {
  return useQuery({
    queryKey: ["exercise-detail", id],
    queryFn: () => fetchExerciseDetail(id!),
    enabled: !!id,
    staleTime: 60 * 60_000,
  });
}

export const LIFT_HISTORY_KEY = ["lift-history"] as const;
export function useLiftHistory() {
  return useQuery({ queryKey: LIFT_HISTORY_KEY, queryFn: () => getLiftHistory(), staleTime: 30_000 });
}

export const MY_WORKOUTS_KEY = ["my-workouts"] as const;
export function useMyWorkouts() {
  return useQuery({ queryKey: MY_WORKOUTS_KEY, queryFn: () => getMyWorkouts(), staleTime: 30_000 });
}
