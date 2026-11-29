# Get started card on new-version Home (new signups only)

## What gets built
A "Get started" card under the Today card (crew card or "Start or join a crew") and above the feed, with up to 3 rows (workout plan, meal plan, How Pactara works), a 0-of-N count and bar, a hide X with 5s Undo toast, a one-time "You're all set" state, and a How Pactara works bottom sheet. Nothing else on Home changes. Classic signup, classic Home and the first-open flow are untouched.

## Who sees it
- Only accounts made through the new signup. Today nothing records that, so a new `profiles.signup_flow` column is added (null for everyone existing); the new signup's server step that sets the new version also sets `signup_flow = 'new'`. Classic members switching versions never get it.
- Shown only after the layout's trial offer has closed (`getLayoutOverlayState()` not pending and not blocking), and only on the tab where the Today card shows.
- No time limit. Gone when hidden, or after "You're all set" has been shown once.
- Loading or any error: renders nothing.

## Saved state (server, per user)
New table `get_started` (owner-only RLS): `user_id` PK, `rows text[]` (the row set frozen at first show), `how_it_works_done_at`, `prior_plan` / `prior_meal_plan` booleans (already had one when the card first appeared), `hidden_at`, `all_done_shown_at`, `created_at`. The row is created the first time the card shows, which freezes which rows exist (where a future Follow row would be added, never mid-way; marked with a TODO).

## How each state is detected
Workout row:
- Plan started: an active `user_plans` row (or `prior_plan` true) -> done; title = plan name, "Week X of Y · Open your plan" from `src/lib/workout-plans.ts`, opens `/plans/<slug>`.
- Finished, no plan: `profiles.plan_quiz` with `completed_at` -> "Your match is ready: [name]" using the same match as QuizMatchCard (`matchPlans`), opens the results step.
- Partly answered: `plan_answers` workout fields (goal, experience, equipment, days) -> "N of 4 answered · Keep going", opens `/find-plan` at the first missing step.
- Otherwise: opens `/find-plan`.
Meal row (only when `meal_plans_enabled` is on; off = row hidden, card counts to 2):
- Done: a `member_meal_plans` row -> meal plan name, "Open your meal plan", opens `/meal-plans/<slug>`.
- Finished, no plan: all meal answers in `plan_answers` -> "Your match is ready: [name]", opens results.
- Partly: count of answered meal questions out of `mealQuestionCount(...)` (4 or 5, real value).
How it works: done when `how_it_works_done_at` is set ("Got it"); done row says "Done" and still opens the sheet.

Rules are pure in a new `src/lib/get-started.ts` (rows, done count, bar width with 4% at 0, subtitles, link targets, all-done/hidden visibility), fed by one authenticated server read `getGetStarted` (`src/lib/get-started.functions.ts`) plus `markHowItWorksDone`, `hideGetStarted`, `undoHideGetStarted`, `markAllDoneShown`.

## Things that don't match how the app works today
1. No `signup_flow` exists; it must be added (above). Accounts already made through the new signup in drafts won't have it; that's fine since the flag has always been off.
2. The workout quiz does not save partial answers: steps 1–3 live only in the URL, and answers are stored only at the results. To support "N of 4 answered", the new-version quiz will also save each answer to `plan_answers` as you go (the meal quiz already does this). Classic quiz unchanged.
3. The Today card shows only on the Following tab; the Get started card follows the same rule.
4. "Already had a plan before the card first showed" can only happen if a plan was started between signup and Home; it is checked once when the row is created.
5. "Gone next app open" after all done: I'll mark it shown when it first renders, so it disappears on the next Home load (including tab return), not strictly next cold launch. Tell me if you want strictly next cold launch.

## Files
- Migration: `profiles.signup_flow`, `get_started` table + grants/RLS.
- `src/lib/new-signup.functions.ts` (set signup_flow), `src/lib/get-started.ts` (+ test), `src/lib/get-started.functions.ts`.
- `src/components/redesign/home/GetStartedCard.tsx`, `HowPactaraWorksSheet.tsx` (+ CSS).
- `src/components/redesign/NewHome.tsx` (mount after Today card).
- `src/components/redesign/NewFindPlan.tsx` (save each answer; honor a results/next-step entry).
- AGENTS.md rule for the card.

## Tests and QA
Unit: row set with/without meals, count/bar, each subtitle state, quiz next step, hidden/undo, all-done once, classic member never eligible.
WebKit at 2x 390x844 with temporary new-signup accounts, flag on during QA then back off: gs-01 default, gs-02 in progress (2 of 4 answered), gs-03 plan started, gs-04 all done, gs-05 hidden toast with Undo, gs-06 sheet, gs-07 no crew, gs-08 meal plans off. Also: card absent while the trial offer is up, absent for a classic member on the new version, survives reload, hidden stays hidden after Undo window. Temporary accounts deleted, full tests and build clean, nothing published.
