import { cleanHandle } from './public-profile';

/**
 * A profile link opened while signed out ("Join free to follow"). Kept in
 * localStorage so it survives signup, onboarding and a relaunch; the signed-in
 * layout applies it once, then it's gone. Expires after 7 days.
 */
const KEY = 'pending-follow';
const TTL_MS = 7 * 86400000;

export function setPendingFollow(handle: string, now = Date.now()) {
  const h = cleanHandle(handle);
  if (!h) return;
  try { localStorage.setItem(KEY, JSON.stringify({ handle: h, at: now })); } catch { /* storage unavailable */ }
}

/** Reads and clears in one step, so a follow is attempted at most once. */
export function takePendingFollow(now = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    localStorage.removeItem(KEY);
    const v = JSON.parse(raw) as { handle?: unknown; at?: unknown };
    if (typeof v.handle !== 'string' || typeof v.at !== 'number' || now - v.at > TTL_MS) return null;
    return cleanHandle(v.handle);
  } catch {
    return null;
  }
}
