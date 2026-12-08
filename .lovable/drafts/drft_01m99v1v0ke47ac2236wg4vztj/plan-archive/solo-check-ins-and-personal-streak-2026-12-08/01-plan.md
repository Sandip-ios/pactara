# Solo check-ins and personal streak

## Goal
A member with no active crew can record and post a check-in ("Just me"), gets a personal streak, sees a crew nudge celebration, and keeps that streak when they later join or start a crew. Crew members see no change.

## 1. Storage options

Today (confirmed in migration 0165): `check_ins.group_id` is required, `post_check_in_attempt(_attempt, _groups uuid[], ...)` rejects an empty array, writes one `check_ins` row plus one `daily_posts` row per crew, and the unique index `check_ins_attempt_crew` is on `(user_id, group_id, attempt_id)`.

A. Nullable `group_id` (recommended)
- Allow `check_ins.group_id` NULL and `daily_posts.group_id` NULL.
- Add partial unique index `(user_id, attempt_id) WHERE group_id IS NULL AND attempt_id IS NOT NULL`; keep the crew index as is (NULL never collides there).
- `daily_posts` conflict target needs a matching solo index `(user_id, local_date) WHERE group_id IS NULL`.
- New RPC `post_solo_check_in_attempt(_attempt, _date, ...)` with the same lock, retry and "first of the day counts" logic. Existing RPC untouched, so crew posting cannot change.
- RLS: add a select policy "own solo rows, or followers when share_with_followers"; crew policies keep their `group_id` predicate and simply never match NULL.
- Pros: one table for every check-in, history naturally includes solo days. Cons: every `.eq/.in("group_id")` read already excludes NULL (safe), but every "all my check-ins" read must be checked.

B. Hidden personal crew per member
- Auto-create a one-person `groups` row flagged `is_personal`. No column changes.
- Cons: personal crews leak into crew lists, counts, invites, admin stats, chat, widgets; every crew surface needs a filter. High risk to existing behavior. Not recommended.

C. Separate `solo_check_ins` table
- Cleanest isolation, but feeds, profile grid, share-your-win, comments/reactions, reports, blocks all key on `check_ins.id`. Duplicates a lot. Not recommended.

Recommendation: A. Schema-only migration via the migration tool; no data in migrations or seed.sql.

## 2. Personal streak and target

- Personal kept days = distinct local dates of all the member's check-ins (solo and any crew), first per day counts.
- Weekly target: same `weeklyTarget`/`restAllowance` from `src/lib/streak-rules.ts`, fed a personal schedule. Source, to confirm in step 1 of work: a `profiles` weekly goal if one exists; otherwise default daily (rest = 2, matching the saved rule "daily = 2"). New column only if nothing exists: `profiles.personal_days_per_week smallint` (nullable, default treated as daily).
- Rest days and freezes: personal freezes use `streak_freezes_used` with NULL `group_id` (same nullable change) so the existing freeze rules apply.
- Pure helper `personalStreak()` in `src/lib/personal-streak.ts` on top of `groupStreak`, so math is not duplicated.

Carry-over when joining or starting a crew:
- On join, the crew streak for that member counts days before `joined_at` from their own personal kept days, so the number does not reset. Implement as: crew streak = `groupStreak` over (crew check-in dates ∪ solo check-in dates before the member's first crew join). Only solo rows, so existing members without solo rows get identical numbers.
- Alternative (simpler, also safe): when the member has never had a crew, the joining server code copies nothing and the Today card shows max(personal, crew) for the first week. I recommend the union approach; it is exact and testable.

## 3. Surfaces to handle a crewless member

- New check-in (`NewCheckInCompose.tsx`): Just me chip, helper text with /crews link, followers copy, Check in enabled; crew path unchanged.
- Check-in submit (`src/lib/posts.functions.ts` / recordCheckIn): call solo RPC when no crews; plan progress, workout session, Health fields and video requirement still apply.
- Celebration: new solo screen (week row, streak title, crew nudge card, Invite a friend / Join a crew / Not now). Shown only when the member has no crews; crew celebration unchanged.
- Home Today card (`home-today.functions.ts`, `home-crew.functions.ts`, `crew-today.ts`): personal streak and week dots when no crew.
- iPhone widget (`widget.server.ts`): today it builds from `group_members`; add a personal branch so the widget shows the personal streak instead of empty.
- Streak at risk 9 PM (`streak-risk-inputs.server.ts`, `streak-risk-plan.ts`): include crewless members with a personal streak above 0; same evening slot claim via `evening-push-plan.ts`.
- Nightly auto-miss (`auto-miss-plan.ts`): personal track, using NULL-group freezes.
- Daily workout push (`daily-workout.server.ts`): confirm it targets members regardless of crew; change only if it filters on membership.
- Profile (`redesign-profile.functions.ts`, `member-profile.functions.ts`, `profile-tabs.ts`, `profile-view.ts`): Stats and Badges use personal streak when no crew; crew chip hidden; posts grid includes solo check-ins.
- Feeds: solo post visible to the member (own profile, own history) and to followers when the toggle is on (follow feed in `home-feed.functions.ts`, `profile-social.*`). Never in any crew feed. Comments, reactions, report, block apply as for followers posts.
- Badges (`badges.functions.ts`, `badges.ts`): milestones from personal streak when no crew; on joining, crew badges use the carried streak.
- Notifications: no crew push for a solo post; followers notification only if it already exists for follower posts.

## 4. Risks for existing members

- Any query reading a member's check-ins without a `group_id` filter would now also return solo rows; audit each (profile grid, lifts, share-post, admin period summary, workout analytics). Admin "unique user-day" counts stay correct since they dedupe by user and day.
- `daily_posts` consumers that join on `group_id` skip NULL safely; Notifications thumbnail logic (gotcha 7) must not assume a crew.
- Crew RPC, index and policies untouched, so crew posting and visibility stay identical.
- Tests: existing suites must pass unchanged.

## 5. Types file
If the migration regenerates `src/integrations/supabase/types.ts`, restore it from main (`git show main:src/integrations/supabase/types.ts`) and add only the nullable `group_id` changes, the new column (if any) and the new RPC signature.

## Technical details: files and order

1. Verify: profile weekly goal source, daily-workout push filter, every check-in read without group filter.
2. Migration: nullable `check_ins.group_id`, `daily_posts.group_id`, `streak_freezes_used.group_id`; solo partial unique indexes; solo RLS select policy; `post_solo_check_in_attempt` RPC with grants; optional `profiles.personal_days_per_week`.
3. Types restore and additions.
4. `src/lib/personal-streak.ts` (pure) and tests: first-of-day counting, weekly target, rest days, carry-over on join.
5. Server: `posts.functions.ts` (recordCheckIn solo path), `home-today.functions.ts`, `home-crew.functions.ts`, `widget.server.ts`, `streak-risk-inputs.server.ts`, `auto-miss-plan.ts`, `badges.functions.ts`, `redesign-profile.functions.ts`, `member-profile.functions.ts`, `home-feed.functions.ts`, `profile-social.server.ts`.
6. UI: `NewCheckInCompose.tsx`, new `SoloCheckInCelebration.tsx` plus its route wiring, Home Today card, profile tabs.
7. Tests for solo RPC (database test), visibility (member, follower on/off, crew members never), and that crew members' streaks are unchanged.
8. AGENTS.md rule for solo check-ins; browser check at 390px of compose, celebration and Home for a crewless test member in this draft only, then cleanup.
