import { cleanHandle } from './public-profile';

/**
 * A profile link opened while signed out ("Join free to follow"). Kept in
 * localStorage so it survives signup, onboarding and a relaunch; the signed-in
 * layout applies it once, then it's gone. Expires after 24 hours.
 */
const KEY = 'pending-follow';
const TTL_MS = 86400000;
const RETURN_KEY = 'pending-profile-return';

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

/** "Sign in" from a profile link: after login, open that person's in-app profile (no follow). */
export function setPendingProfileReturn(memberId: string, now = Date.now()) {
  if (!/^[0-9a-f-]{36}$/i.test(memberId)) return;
  try { localStorage.setItem(RETURN_KEY, JSON.stringify({ id: memberId, at: now })); } catch { /* storage unavailable */ }
}

export function takePendingProfileReturn(now = Date.now()): string | null {
  try {
    const raw = localStorage.getItem(RETURN_KEY);
    if (!raw) return null;
    localStorage.removeItem(RETURN_KEY);
    const v = JSON.parse(raw) as { id?: unknown; at?: unknown };
    if (typeof v.id !== 'string' || typeof v.at !== 'number' || now - v.at > TTL_MS) return null;
    return /^[0-9a-f-]{36}$/i.test(v.id) ? v.id : null;
  } catch {
    return null;
  }
}
