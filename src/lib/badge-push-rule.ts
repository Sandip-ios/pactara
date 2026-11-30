/** Decides whether a badge sync should send a silent badge push. Pure. */
export const BADGE_PUSH_MIN_INTERVAL_MS = 60_000;

export function shouldSendBadgePush(input: {
  previous: number | null;
  next: number;
  tokenCount: number;
  lastSentAt: number | null;
  now: number;
}): boolean {
  if (input.tokenCount <= 0) return false;
  if (input.previous !== input.next) return true;
  if (input.next !== 0) return false;
  return input.lastSentAt === null || input.now - input.lastSentAt >= BADGE_PUSH_MIN_INTERVAL_MS;
}
