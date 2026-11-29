// Pure rules for the "Your free week ends in 2 days" push.

export const TRIAL_REMINDER_WINDOW_MS = 48 * 60 * 60 * 1000;

export type TrialRow = {
  user_id: string;
  is_active: boolean | null;
  period_type: string | null;
  trial_ends_at: string | null;
  auto_renew_off_at: string | null;
  trial_reminder_sent_at: string | null;
};

/** Still trialing, auto-renew on, ends within 48h, not reminded yet. */
export function isTrialReminderDue(row: TrialRow, now: Date): boolean {
  if (row.period_type !== "TRIAL" || row.is_active === false) return false;
  if (row.auto_renew_off_at || row.trial_reminder_sent_at || !row.trial_ends_at) return false;
  const ends = new Date(row.trial_ends_at).getTime();
  if (!Number.isFinite(ends)) return false;
  const left = ends - now.getTime();
  return left > 0 && left <= TRIAL_REMINDER_WINDOW_MS;
}

function safeZone(timeZone: string | null | undefined): string {
  if (!timeZone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return "UTC";
  }
}

export function trialReminderCopy(trialEndsAt: string, timeZone?: string | null) {
  const date = new Date(trialEndsAt).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: safeZone(timeZone),
  });
  return {
    title: "Your free week ends in 2 days",
    body: `Your Pactara plan starts on ${date}. You can cancel anytime before in Settings.`,
  };
}
