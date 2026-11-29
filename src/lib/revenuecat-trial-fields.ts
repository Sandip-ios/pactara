// Pure mapping from a RevenueCat webhook event to the trial columns on subscriptions.

export type TrialEvent = {
  type?: string | null;
  period_type?: string | null;
  purchased_at_ms?: number | null;
  expiration_at_ms?: number | null;
  event_timestamp_ms?: number | null;
};

export type TrialFields = {
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  auto_renew_off_at?: string | null;
  trial_reminder_sent_at?: string | null;
};

const iso = (ms: unknown) => (Number(ms) > 0 ? new Date(Number(ms)).toISOString() : null);

export function trialFieldsForEvent(event: TrialEvent, existingTrialEndsAt: string | null): TrialFields {
  const out: TrialFields = {};
  const type = String(event.type ?? "");
  if (event.period_type === "TRIAL") {
    const ends = iso(event.expiration_at_ms);
    if (ends) {
      out.trial_ends_at = ends;
      const started = iso(event.purchased_at_ms);
      if (started) out.trial_started_at = started;
      const sameTrial = existingTrialEndsAt && new Date(existingTrialEndsAt).getTime() === new Date(ends).getTime();
      // A new trial end (a new trial) re-arms the reminder.
      if (!sameTrial) out.trial_reminder_sent_at = null;
    }
  }
  if (type === "CANCELLATION" || type === "EXPIRATION") {
    out.auto_renew_off_at = iso(event.event_timestamp_ms) ?? new Date().toISOString();
  } else if (type === "UNCANCELLATION" || type === "RENEWAL" || type === "INITIAL_PURCHASE") {
    out.auto_renew_off_at = null;
  }
  return out;
}
