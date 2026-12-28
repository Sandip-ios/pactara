/**
 * The 7 free days, worked out in one place. They count from the account, except
 * for an account made on the public quiz: there they count from the first time
 * the signed-in app was opened (quiz_signups.app_opened_at, written only by the
 * server), and not at all before that. Pure.
 */
export const TRIAL_DAYS = 7;
const DAY = 86_400_000;

/** `quiz` is the member's quiz_signups row; null or undefined for everyone else. */
export function trialStart(accountCreated: number, quiz: { app_opened_at: string | null } | null | undefined, now: number): number {
  if (!quiz) return accountCreated;
  return quiz.app_opened_at ? new Date(quiz.app_opened_at).getTime() : now;
}
export const trialOver = (start: number, now: number) => now - start > TRIAL_DAYS * DAY;
export const trialDaysLeft = (start: number, now: number) => Math.max(0, TRIAL_DAYS - Math.floor((now - start) / DAY));
export const trialPercent = (start: number, now: number) => Math.min(100, Math.max(0, (Math.floor((now - start) / DAY) / TRIAL_DAYS) * 100));
