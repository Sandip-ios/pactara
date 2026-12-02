# Workout Match announcement deployment

## Status: publishing activates delivery

The guarded schedule is now recorded in `drizzle/migrations/0162_schedule_workout_match_announcement.sql`. After the merge order below is completed, **publishing activates delivery on the next hourly run after publish**, subject to each member's local-time window and the fixed end date. No manual schedule setup is needed. No real push service was called during QA.

The three migrations contain schema/routines and schedule configuration only, with no initial member rows or backfill. Accepting this draft applies those changes to the app automatically; this draft's own data does not move to the app.

## Required merge order and reserved migration 0159

1. Accept the feature-intros draft containing `0159_feature_intros_seen.sql` first.
2. Refresh this announcement draft from the updated app before accepting it. Keep the real 0159 journal entry and snapshot from that merge, then append this draft's 0160, 0161 and 0162 entries. Link `0160_snapshot.json.prevId` to the actual `0159_snapshot.json.id`, keeping the existing 0161 → 0160 and 0162 → 0161 snapshot links. Verify the announcement journal timestamps are strictly later than 0159 and the newest applied migration; if needed, advance only this draft's three timestamps before checking the journal.
3. Accept this announcement draft, then publish before December 9 at 13:04 UTC.

This branch deliberately has no 0159 file, snapshot or journal entry. Its journal jumps from 0158 to 0160 and its first announcement snapshot currently links to 0158, the last snapshot actually present. The other draft's timestamp and snapshot ID were not available in the local repository, so neither was invented or copied into this branch. The refresh in step 2 must supply the real 0159 parent before acceptance; do not merge the announcement first.

Announcement migration order:
- `0160_workout_match_announcement_claims.sql`
- `0161_workout_match_announcement_hourly_dispatch.sql`
- `0162_schedule_workout_match_announcement.sql`

## Existing hourly pattern

- Existing production hourly job: `streak-risk-reminder`, at `0 * * * *` (24 runs a day).
- Its recorded schedule lives in `drizzle/migrations/0005_schedule_streak_risk_reminder.sql` and calls `/api/public/hooks/streak-risk`.
- Those older hooks accept the publishable key. They are unchanged, and the announcement does **not** piggyback on their public-key authorization.
- The new job uses the same hourly pattern. Its configuration is created by 0162, not by changing the existing streak reminder.

## Private production schedule

Migration 0162 first checks that `pg_cron`, `pg_net` and the `cron` schema exist. If any is missing, it does nothing. Otherwise it unschedules any job named `workout-match-announcement`, then registers that name on `0 * * * *`, executing `SELECT public.dispatch_workout_match_announcement();`. It does not schedule the URL with only an `apikey` header. Draft delivery remains disabled by the existing host/runtime guards even if the draft supports the scheduling extensions.

The dispatch routine lives in `drizzle/migrations/0161_workout_match_announcement_hourly_dispatch.sql`. It requires that active job to exist, issues a random five-minute ticket and calls the fixed published URL `/api/public/hooks/workout-match-announcement`. The route consumes the ticket atomically before processing members. Reused/expired/random tickets and the publishable key cannot authorize a broadcast. No ticket or device token is logged.

The hook rejects dev, drafts, preview hosts and local backends before loading delivery code. It only allows `https://pactara.lovable.app`, so accepting the draft without publishing does not activate delivery. After expiry, its next authorized invocation removes the hourly job through `stop_workout_match_announcement`.

Hourly checks are necessary for members in different local timezones; delivery may wait up to an hour. The hook sends nothing at or after expiry and removes the job on the next authorized run. Publishing after expiry will never send this announcement.

## Stop early

From a privileged production SQL session, run:

```sql
SELECT public.stop_workout_match_announcement();
```

This unschedules `workout-match-announcement` without deleting claims or changing other reminders. It stops future hourly runs; a run already in progress may finish. Do not delete claim rows, because they are the permanent at-most-once record. The stop helper remains service-only and is not a public broadcast control.

## Rules

- Copy, `/match`, ID `workout-match-2026-12` and dates live in `src/lib/announcements.ts`.
- Window: December 2, 2026 at 13:04 UTC through December 9 at 13:04 UTC, end exclusive. The fixed cutoff is not extended by publishing later.
- New version means **both** `new_version_enabled = true` and `app_version = 'new'`, matching `resolveAppVersion` without preview overrides.
- Explicit push opt-in and at least one FCM token or web subscription are required, regardless of daily-reminder opt-in.
- Any Match history or setup excludes the member. Deleted/missing auth accounts and currently banned accounts are excluded. Member-to-member blocks do not suppress this actorless announcement, just as existing push fan-out only applies bilateral blocks when a sender exists.
- Candidate filtering applies the 08:00–20:59 member-local window before the 500-member limit, avoiding starvation by sleeping members. Missing/invalid timezones fall back to UTC.
- A primary-key claim is inserted before any push. Failed or uncertain sends retain their claim forever and never retry. Successful counts measure members with at least one accepted device delivery, not devices or confirmed phone presentation.
- The real clock is checked between batches and again before sending. Logs include eligible, claimed, delivered and failed counts. Delivery batches run at most ten members concurrently.

## Verified QA

Four temporary auth accounts, preferences and fake device registrations were created only in this draft. Delivery was replaced with a capture callback, never real FCM or Web Push.

| Temporary member | First run | Second run |
| --- | --- | --- |
| New version, push enabled, no Match use | Captured once | Excluded by existing claim |
| Classic, push enabled | Excluded | Excluded |
| New version, push off | Excluded | Excluded |
| New version, existing Match setup | Excluded | Excluded |

First counts: eligible 1, claimed 1, delivered 1 (captured), failed 0. Second counts: all 0. Public-key claim access was rejected; a ticket was accepted once and rejected on replay. All four members, devices, preferences, Match rows, claims and tickets were removed. Final draft counts: profiles 0, announcement claims 0, hook tickets 0. No changes to `db/seed.sql` and no `public/qa` files.

Tests: 21 announcement checks pass. Full-suite results from the original implementation: 2,171 pass, 14 fail in the pre-existing blocked-word database tests, matching the issue already recorded in the roadmap. Migration-history check passes with the reserved 0159 gap. Draft hook POST returns HTTP 403 with delivery disabled.