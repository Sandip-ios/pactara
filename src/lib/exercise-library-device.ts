import type { QueryClient } from "@tanstack/react-query";
import type { LibraryExercise } from "@/lib/exercise-library";

/**
 * The exercise catalog kept on the device between launches, for one account at
 * a time (it includes that member's own exercises). The copy carries the time
 * it was fetched: the app treats it exactly like a catalog fetched then, so it
 * is refreshed in the background on the usual schedule, and an unchanged
 * catalog keeps the very same data in place (nothing on screen rebuilds).
 */
const KEY = "pactara-exercise-library:v1";
const MAX_AGE_MS = 30 * 24 * 60 * 60_000;
const LIBRARY_KEY = ["exercise-library"] as const;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
type Saved = { user: string; at: number; items: LibraryExercise[] };

function store(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function saveDeviceLibrary(userId: string, items: LibraryExercise[], now = Date.now(), s: Store | null = store()): void {
  if (!items.length) return;
  try {
    s?.setItem(KEY, JSON.stringify({ user: userId, at: now, items } satisfies Saved));
  } catch {
    // Full or blocked storage: the catalog is simply fetched at the next launch.
    try { s?.removeItem(KEY); } catch { /* ignore */ }
  }
}

export function readDeviceLibrary(userId: string, now = Date.now(), s: Store | null = store()): { at: number; items: LibraryExercise[] } | null {
  try {
    const raw = s?.getItem(KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<Saved> | null;
    if (!saved || saved.user !== userId || typeof saved.at !== "number" || !Array.isArray(saved.items) || !saved.items.length) return null;
    if (saved.at > now || now - saved.at > MAX_AGE_MS) return null;
    return { at: saved.at, items: saved.items };
  } catch {
    return null;
  }
}

export function clearDeviceLibrary(s: Store | null = store()): void {
  try { s?.removeItem(KEY); } catch { /* ignore */ }
}

/** Puts the device copy in the app's cache when nothing is there yet. Returns whether a copy was used. */
export function primeExerciseLibrary(queryClient: QueryClient, userId: string): boolean {
  if (queryClient.getQueryState(LIBRARY_KEY)) return false;
  const saved = readDeviceLibrary(userId);
  if (!saved) return false;
  queryClient.setQueryData(LIBRARY_KEY, saved.items, { updatedAt: saved.at });
  return true;
}
