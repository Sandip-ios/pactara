/**
 * Discover search picks: ordered selection, part/muscle coverage for the tray,
 * and adding picks to a new or saved workout (skipping ones already in it). Pure.
 */
import type { SearchExercise, SearchTab } from "./exercise-search";

/** Tap the circle: add at the end, or remove and renumber the rest. */
export function togglePick(picked: readonly string[], id: string): string[] {
  return picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id];
}
/** 1-based pick number, or null when not picked. */
export const pickNumber = (picked: readonly string[], id: string): number | null => {
  const i = picked.indexOf(id);
  return i < 0 ? null : i + 1;
};

/** Tabs covered by at least one pick. */
export function coveredTabs<T extends SearchExercise>(tabs: readonly SearchTab<T>[], picked: readonly string[]): string[] {
  return tabs.filter((t) => t.exercises.some((e) => picked.includes(e.id))).map((t) => t.key);
}

export type Coverage = { done: boolean; text: string; covered: number; total: number };
/** Tray line: "2 of 4 parts · add Brachialis, Brachioradialis" or "✓ Hits all 4 parts of your biceps". */
export function coverageLine<T extends SearchExercise>(tabs: readonly SearchTab<T>[], picked: readonly string[], noun: "parts" | "muscles", possessive: string): Coverage | null {
  if (!picked.length || !tabs.length) return null;
  const covered = coveredTabs(tabs, picked);
  const total = tabs.length;
  if (covered.length === total) return { done: true, covered: total, total, text: `Hits all ${total} ${noun} of ${possessive}` };
  const missing = tabs.filter((t) => !covered.includes(t.key)).map((t) => t.label);
  return { done: false, covered: covered.length, total, text: `${covered.length} of ${total} ${noun} · add ${missing.join(", ")}` };
}

/** Labels of the tabs an exercise is in, for chips and the name sheet ("Brachialis + Brachioradialis"). */
export function tabLabelsOf<T extends SearchExercise>(tabs: readonly SearchTab<T>[], id: string): string[] {
  return tabs.filter((t) => t.exercises.some((e) => e.id === id)).map((t) => t.label);
}
/** Tray chip second line: the one part, or "2 parts". */
export function chipSub(labels: readonly string[], fallback: string): string {
  if (labels.length === 1) return labels[0]!;
  if (labels.length > 1) return `${labels.length} parts`;
  return fallback;
}

export type WorkoutItem = { exerciseId: string; sets: number; reps?: string; seconds?: number; restSeconds?: number; tip?: string; circuit?: import("./workout-circuit").Circuit };
type Dose = { sets: number; reps: string; seconds?: number };

/** A new item with the builder's default dose. */
export function pickItem(id: string, dose: Dose): WorkoutItem {
  return { exerciseId: id, sets: dose.sets, ...(dose.reps ? { reps: dose.reps } : {}), ...(dose.seconds ? { seconds: dose.seconds } : {}) };
}

/** Append picks to the end of a saved workout, skipping any already in it. */
export function appendPicks(existing: readonly WorkoutItem[], picks: readonly WorkoutItem[]): { items: WorkoutItem[]; added: string[]; skipped: string[] } {
  const have = new Set(existing.map((i) => i.exerciseId));
  const added: string[] = [];
  const skipped: string[] = [];
  const items = [...existing];
  for (const p of picks) {
    if (have.has(p.exerciseId)) skipped.push(p.exerciseId);
    else {
      have.add(p.exerciseId);
      added.push(p.exerciseId);
      items.push(p);
    }
  }
  return { items, added, skipped };
}

const listNames = (names: readonly string[]) => (names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** "Added 3 exercises to Arm day" / "Added 2 to Arm day. Hammer Curl was already in it." */
export function addedToast(workout: string, added: number, skippedNames: readonly string[]): string {
  const was = skippedNames.length === 1 ? "was" : "were";
  if (!added) return `${listNames(skippedNames)} ${was} already in ${workout}.`;
  if (!skippedNames.length) return `Added ${added} ${added === 1 ? "exercise" : "exercises"} to ${workout}`;
  return `Added ${added} to ${workout}. ${listNames(skippedNames)} ${was} already in it.`;
}

/** Name sheet default: "Biceps workout". */
export const defaultWorkoutName = (title: string | null) => (title ? `${title} workout` : "New workout");
