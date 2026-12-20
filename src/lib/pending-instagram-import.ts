import { isShortcode } from "@/lib/instagram-import";

/**
 * A reel imported while signed out (/import). The shortcode waits in
 * localStorage through signup, login, onboarding and an app relaunch; Home
 * saves it to the new member's profile once they are in.
 */
const KEY = "pending-instagram-import";

export function setPendingInstagramImport(shortcode: string) {
  try {
    if (isShortcode(shortcode)) localStorage.setItem(KEY, shortcode);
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

export function clearPendingInstagramImport() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

/** After a save attempt: keep the code only when trying again later can still work. */
export function keepPendingAfter(outcome: "saved" | "exists" | "missing" | "unclear" | "error"): boolean {
  return outcome === "error";
}
