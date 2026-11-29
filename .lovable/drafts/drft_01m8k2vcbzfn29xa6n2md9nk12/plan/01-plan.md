# New-version trial offer + 2-day trial reminder

## What changes for members
- New-version members who just signed up see "How your free week works" instead of today's intro offer. Classic members and the "trial ended" paywall are unchanged.
- It still shows once after signup, triggered the same way it is now.
- Two days before a free trial ends, the member gets one push: "Your free week ends in 2 days" / "Your Pactara plan starts on [date]. You can cancel anytime before in Settings." Tapping it opens the app on Home.

## The offer screen
- New component `NewTrialOffer.tsx` built to the mockup (390x844, Inter). It reuses the purchase, restore, retry and error code that the intro offer uses today, moved into a shared hook, so both screens behave the same.
- Timeline: "Account created" is always crossed out with the filled check. "Today" shows the free week starting. The Reminder date is trial end minus 2 days and "Plan starts" is the trial end date, formatted like "Dec 4" in the member's own time zone.
- Trial length comes from the selected product's intro offer in RevenueCat (unit × count, so "1 week" becomes 7 days). If there isn't one, it falls back to 7 days. Choosing Monthly recalculates the dates if that product has a different trial.
- Yearly is selected by default. Prices come from RevenueCat, with the mockup numbers as fallbacks. "SAVE N%" is worked out from the real prices (1 − yearly ÷ (monthly × 12), rounded down). The badge is hidden if the saving can't be worked out or is 0 or less.
- The line under the button follows the selected plan: "$0 today, then {price}/year" or "{price}/month", then ". Renews until you cancel."
- The button reads "Start my free week". While processing it says "Starting..." and is disabled. Errors show in red above it, as they do today.
- "Not now" and the X both call the same dismiss as today. Restore uses the existing restore. Terms and Privacy use the same /terms and /privacy links as today.
- On screens under 740px tall, the content scrolls while the button area stays pinned, with a white fade above it (the same pattern as the crew name step).
- Not eligible for a trial: before showing the offer, ask the store whether the yearly product's trial is available to this person. If it says ineligible, skip the offer, clear the trigger and go to Home. If the store's answer is unknown, show the offer, the same as today.

## The trial reminder
- Data: the subscription row we already sync from the RevenueCat webhook has `period_type` (TRIAL while trialing) and `expires_at` (the trial end while trialing). It doesn't keep the trial's start, or whether auto-renew was turned off once a later event overwrites `last_event_type`. A migration adds:
  - `trial_started_at` and `trial_ends_at`: set when the event's period_type is TRIAL, from purchased_at and expiration.
  - `auto_renew_off_at`: set on CANCELLATION or EXPIRATION, and cleared on UNCANCELLATION or RENEWAL.
  - `trial_reminder_sent_at`: the claim that makes the push go out once per trial.
- Who gets it: period_type is still TRIAL, auto-renew is still on, `trial_ends_at` is within the next 48 hours (and later than now), and no reminder has been sent for this trial. Converted trials (period_type NORMAL) and cancelled ones drop out by themselves.
- Schedule: a new hook `/api/public/hooks/trial-reminder`, protected by the same apikey check as the other hooks. A new hourly cron job calls it, scheduled like the existing reminder crons. Because it runs hourly, the push goes out within about an hour of the 48-hour mark.
- Sending once: an atomic update sets `trial_reminder_sent_at` only where it is null and `trial_ends_at` matches. If a later trial ever gets a new end date, the sent mark resets in the webhook.
- The push goes out through the existing FCM sender to the member's devices and respects their push setting. The date is shown in their profile time zone. Tapping it opens Home. This push is separate from the evening slot, so it doesn't use the 8–9 PM claim.
- The rules are pure in `src/lib/trial-reminder.ts`: who's due, the copy, and the date. The webhook field mapping is pure in `src/lib/revenuecat-trial-fields.ts`.

## Things in the design that don't match how the app works today
1. On the web there is no store, so neither the prices nor trial eligibility can be checked there. Today's intro offer already shows fallback prices on the web, and purchases only work in the iOS app. The new offer will behave the same way on the web (fallback prices, shown to everyone).
2. Eligibility comes from Apple through RevenueCat (`checkTrialOrIntroductoryPriceEligibility`), and that check only works on iOS. Apple sometimes answers "unknown", for example in sandbox or before products load. In that case the offer is shown.
3. "Account created" is always shown as done, which is right because the offer only appears after signup.
4. The design promises "We'll let you know 2 days before it ends." Apple doesn't send its own reminder for a 7-day trial, so this push will be our only reminder. It reaches only members who have notifications on, which the screen can't promise.
5. The reminder can only be as accurate as the webhook. Until the RevenueCat webhook is delivering in production, no reminders will go out. Trials started before this ships don't have `trial_ends_at` stored; I'll fill it in from existing rows where period_type = TRIAL and expires_at is in the future.
6. The "Cancel in Settings" wording points to iPhone Settings, which is where Apple subscriptions are cancelled. The app has no cancel screen of its own.

## Files
- New: `src/components/redesign/NewTrialOffer.tsx` (+ css), `src/lib/use-paywall-purchase.ts` (purchase, restore and retry pulled out of TrialEndedPaywall so it stays the same), `src/lib/trial-offer.ts` (pure: trial days, dates, savings, fine-print line), `src/lib/trial-reminder.ts`, `src/lib/revenuecat-trial-fields.ts`, `src/routes/api/public/hooks/trial-reminder.ts`, tests for each pure module.
- Changed: `src/components/TrialEndedPaywall.tsx` (uses the shared hook, no visible change), `src/lib/revenuecat.ts` (adds intro-offer and eligibility helpers, entitlement untouched), `src/routes/_authenticated/route.tsx` (picks the new offer for app_version new and skips it when the member isn't eligible), `src/routes/api/public/hooks/revenuecat.ts` (writes the new trial fields), `src/routes/paywall-preview.tsx` (adds the new offer for QA).
- Migration: the subscription columns, the backfill, and the hourly cron job for the trial reminder.

## Test plan
- Unit tests: trial length from the intro offer (week, days, none falls back to 7); the reminder and plan dates, including across a month boundary; the savings number from real prices; the fine-print line for each plan; webhook mapping (trial start, cancel, uncancel, convert); and who is due for a reminder (in the window, not sent yet, cancelled, converted, already sent).
- Testing the reminder without waiting 5 days: in this draft's data I'll add a temporary trialing member whose trial ends in 47 hours, plus cancelled, converted and already-sent controls. Then I'll call the hook directly. The test passes when exactly one claim is recorded, the push payload has the right date, and a second call sends nothing. Afterwards I'll delete the rows.
- WebKit QA at 2x on the preview page and in the signup flow as a new-version account: the screens at 390x844 and 375x667 (button pinned, fade, nothing overlapping), the Monthly toggle changing the fine print, Not now and X reaching Home, and a classic account still seeing the old offer. Screenshots go to public/qa as nt-01…nt-04. All temporary data is cleaned up, and the new-signup flag stays off.
- Still needs a real iPhone: the real prices, the trial length, the eligibility check, a sandbox purchase, and the push arriving on a device.
