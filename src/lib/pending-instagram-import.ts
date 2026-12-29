import { isShortcode, readRounds, savedFromInstagram } from "@/lib/instagram-import";

/**
 * A reel imported while signed out (/import). The shortcode waits in
 * localStorage through signup, login, onboarding and an app relaunch; Home
 * (new version and classic alike) saves it to the member's account once they
 * are in, so nothing stays stuck.
 */
const KEY = "pending-instagram-import";
/** The rounds chosen on the public page for its circuits, with the reel they belong to. */
const ROUNDS_KEY = "pending-instagram-import-rounds";

export function setPendingInstagramImport(shortcode: string, rounds: Readonly<Record<string, number>> = {}) {
  try {
    if (!isShortcode(shortcode)) return;
    localStorage.setItem(KEY, shortcode);
    if (Object.keys(rounds).length) localStorage.setItem(ROUNDS_KEY, JSON.stringify({ shortcode, rounds }));
    else localStorage.removeItem(ROUNDS_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function getPendingInstagramImport(): string | null {
  try {
    const v = localStorage.getItem(KEY);
    return isShortcode(v) ? v : null;
  } catch {
    return null;
  }
}

/** Chosen rounds for that reel; empty when none were changed. */
export function getPendingInstagramRounds(shortcode: string): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(ROUNDS_KEY) ?? "null") as { shortcode?: string; rounds?: unknown } | null;
    return v?.shortcode === shortcode ? readRounds(v.rounds) : {};
  } catch {
    return {};
  }
}

export function clearPendingInstagramImport() {
  try {
    localStorage.removeItem(ROUNDS_KEY);
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** After a save attempt: keep the code only when trying again later can still work. */
export function keepPendingAfter(outcome: "saved" | "exists" | "missing" | "unclear" | "error"): boolean {
  return outcome === "error";
}

/**
 * Where a just-claimed import lands. New version: Profile on the Meals or
 * Workouts tab, with Undo. Classic has no Meals screen and no profile tabs,
 * so a workout opens My workouts and a meal stays put; both still save.
 */
export function pendingImportLanding(version: "new" | "classic", kind: "workout" | "meal", saved = 1): { toast: string; to: "/profile" | "/workouts" | null; tab?: "meals" | "workouts"; undo: boolean } {
  const copy = savedFromInstagram(kind, saved);
  if (version === "new") return { toast: copy.toast, to: "/profile", tab: copy.tab, undo: true };
  return { toast: copy.toast, to: kind === "workout" ? "/workouts" : null, undo: false };
}
