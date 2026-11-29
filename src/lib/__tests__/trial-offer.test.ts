import { describe, expect, it } from "vitest";
import { offerFinePrint, offerTimeline, trialDaysFromIntro, yearlySavingsPercent } from "../trial-offer";
import { isTrialReminderDue, trialReminderCopy, type TrialRow } from "../trial-reminder";
import { trialFieldsForEvent } from "../revenuecat-trial-fields";

describe("trial length", () => {
  it("reads a free 1-week intro offer as 7 days", () => {
    expect(trialDaysFromIntro({ price: 0, periodUnit: "WEEK", periodNumberOfUnits: 1, cycles: 1 })).toBe(7);
  });
  it("reads a 3-day intro offer", () => {
    expect(trialDaysFromIntro({ price: 0, periodUnit: "DAY", periodNumberOfUnits: 3, cycles: 1 })).toBe(3);
  });
  it("falls back to 7 days with no intro offer", () => {
    expect(trialDaysFromIntro(null)).toBe(7);
  });
  it("a paid intro price is not a free trial", () => {
    expect(trialDaysFromIntro({ price: 0.99, periodUnit: "MONTH", periodNumberOfUnits: 1, cycles: 1 })).toBe(7);
  });
});

describe("timeline dates", () => {
  it("reminder is trial end minus 2 days, plan starts at trial end", () => {
    const t = offerTimeline(new Date(2026, 10, 29), 7);
    expect(t.reminderLabel).toBe("Dec 4");
    expect(t.planStartsLabel).toBe("Dec 6");
  });
  it("crosses a month boundary", () => {
    const t = offerTimeline(new Date(2026, 0, 28), 7);
    expect(t.reminderLabel).toBe("Feb 2");
    expect(t.planStartsLabel).toBe("Feb 4");
  });
});

describe("savings and fine print", () => {
  it("computes SAVE % from real prices, rounded down", () => {
    expect(yearlySavingsPercent(12.99, 79.99)).toBe(48);
    expect(yearlySavingsPercent(10, 60)).toBe(50);
  });
  it("hides the badge when there is no saving", () => {
    expect(yearlySavingsPercent(5, 60)).toBeNull();
    expect(yearlySavingsPercent(null, 60)).toBeNull();
  });
  it("fine print follows the plan", () => {
    expect(offerFinePrint("yearly", "$79.99")).toBe("$0 today, then $79.99/year. Renews until you cancel.");
    expect(offerFinePrint("monthly", "$12.99")).toBe("$0 today, then $12.99/month. Renews until you cancel.");
  });
});

describe("trial reminder", () => {
  const now = new Date("2026-12-04T10:00:00Z");
  const base: TrialRow = {
    user_id: "u",
    is_active: true,
    period_type: "TRIAL",
    trial_ends_at: "2026-12-06T09:00:00Z",
    auto_renew_off_at: null,
    trial_reminder_sent_at: null,
  };
  it("is due within 48 hours of the end", () => expect(isTrialReminderDue(base, now)).toBe(true));
  it("not yet due 3 days out", () =>
    expect(isTrialReminderDue({ ...base, trial_ends_at: "2026-12-07T11:00:00Z" }, now)).toBe(false));
  it("not after cancelling auto-renew", () =>
    expect(isTrialReminderDue({ ...base, auto_renew_off_at: "2026-12-02T00:00:00Z" }, now)).toBe(false));
  it("not after the trial converted", () => expect(isTrialReminderDue({ ...base, period_type: "NORMAL" }, now)).toBe(false));
  it("only once", () =>
    expect(isTrialReminderDue({ ...base, trial_reminder_sent_at: "2026-12-04T09:00:00Z" }, now)).toBe(false));
  it("copy names the plan start date in the member's zone", () => {
    expect(trialReminderCopy("2026-12-06T03:00:00Z", "America/New_York")).toEqual({
      title: "Your free week ends in 2 days",
      body: "Your Pactara plan starts on December 5. You can cancel anytime before in Settings.",
    });
  });
});

describe("webhook trial fields", () => {
  it("a trial start stores start and end and arms the reminder", () => {
    expect(
      trialFieldsForEvent(
        { type: "INITIAL_PURCHASE", period_type: "TRIAL", purchased_at_ms: Date.UTC(2026, 10, 29), expiration_at_ms: Date.UTC(2026, 11, 6) },
        null,
      ),
    ).toEqual({
      trial_started_at: "2026-11-29T00:00:00.000Z",
      trial_ends_at: "2026-12-06T00:00:00.000Z",
      trial_reminder_sent_at: null,
      auto_renew_off_at: null,
    });
  });
  it("cancelling during the same trial keeps the sent mark and records auto-renew off", () => {
    const f = trialFieldsForEvent(
      { type: "CANCELLATION", period_type: "TRIAL", expiration_at_ms: Date.UTC(2026, 11, 6), event_timestamp_ms: Date.UTC(2026, 11, 1) },
      "2026-12-06T00:00:00.000Z",
    );
    expect(f.auto_renew_off_at).toBe("2026-12-01T00:00:00.000Z");
    expect("trial_reminder_sent_at" in f).toBe(false);
  });
  it("uncancel turns auto-renew back on", () => {
    expect(trialFieldsForEvent({ type: "UNCANCELLATION", period_type: "TRIAL", expiration_at_ms: Date.UTC(2026, 11, 6) }, "2026-12-06T00:00:00.000Z").auto_renew_off_at).toBeNull();
  });
  it("conversion to paid leaves trial dates alone", () => {
    expect(trialFieldsForEvent({ type: "RENEWAL", period_type: "NORMAL", expiration_at_ms: Date.UTC(2027, 11, 6) }, "2026-12-06T00:00:00.000Z")).toEqual({ auto_renew_off_at: null });
  });
});
