import { isShareCode } from "@/lib/workout-share";

/**
 * A shared-meal link opened while signed out. Kept in localStorage so it
 * survives signup, login, onboarding and an app relaunch; Home saves the meal
 * once the member is in.
 */
const KEY = "pending-shared-meal";

export function setPendingSharedMeal(code: string) {
  try {
    if (isShareCode(code)) localStorage.setItem(KEY, code);
  } catch {
    /* storage unavailable */
  }
}

export function getPendingSharedMeal(): string | null {
  try {
    const v = localStorage.getItem(KEY);
    return isShareCode(v) ? v : null;
  } catch {
    return null;
  }
}

export function clearPendingSharedMeal() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
