# Ended pacts: drop off Today, show a renew or end card

## Who can do what today (confirmed in code, kept as is)
- Renew pact: owner only. The database rejects anyone else ("Only the person who runs this crew can start the next pact") and refuses while the current pact is not done.
- End crew: owner only. The database rejects anyone else; ending keeps memberships and history.
- Members who are not the owner see, instead of the two buttons, one white outlined full-width button "💬 Ask {owner first name} to renew" that opens that crew's chat, with a small centered line under it: "Only the person who runs this crew can renew or end it." Their sub line drops "Go again?".

## What the member sees
1. A crew whose last pact day (start + duration - 1, member's local date) has passed:
   - leaves the Today card crew list and its counts ("Checked in today · all 4 crews", "1 of 2 checked in"),
   - leaves the check-in composer's crew choices and is never pre-selected,
   - stops triggering the daily workout, evening and 9 PM streak-risk reminders.
   It is not ended; feed, chat, profile history and the crew page stay.
2. At the top of the Today card, one pact-complete card per such crew: #FFF7E6 box, #FCE3B0 border, trophy in a #FDECC8 circle, "{Crew} finished its {N}-day pact", "{start} to {last day} · You showed up {X} days. Go again?", purple "Renew pact" and white outlined "End crew".
3. Renew pact opens the existing next-pact screen (pre-filled with the current length and workouts a week, starting today). End crew opens a confirm sheet, then uses the existing end-crew action.
4. A crew on its last day stays in the list and shows "last day today" next to its count.

## Places that treat a crew as active (ended_at is null)
Will change (add the "pact over" check on top of ended_at):
- `home-crew.functions.ts` + `crew-today.ts`: Today card list, counts, pact-complete entries, last-day flag.
- `check-in.notes.tsx`, `daily-posts.functions.ts` (crew choice queries), `workouts.functions.ts` (workout check-in crew list): composer choices and default. The posting path also skips pact-over crews so a stale screen cannot post there.
- `streak-risk-inputs.server.ts`: feeds the 9 PM at-risk push, evening reminder and daily workout push (`hooks/evening-reminder.ts`, `hooks/daily-workout.ts`).
- `hooks/daily-reminder.ts` and the evening-reminder pact-sign / solo-nudge queries.
- `widget.server.ts`: the home widget's today crews, to match the Today card.

Will not change (still active by design):
- Chat, comments, reactions, feed, activity links: `chat.functions.ts`, `comment-reads.functions.ts`, `posts.functions.ts`, `activity-deeplink.functions.ts`, `crew-lifecycle(.server).ts`, `notifications.functions.ts`, `notify.server.ts`.
- Crew pages, settings, membership, invites: `groups.functions.ts`, `group-today.functions.ts`, `crew-management.functions.ts`, `crew-join*.ts`, `invite.functions.ts`, `new-signup.functions.ts`, `signup-pact.server.ts`, invite claim/defer/og routes, `pact.functions.ts`, `pact-cycle.functions.ts` (renew needs the crew active).
- Profiles, stats, sharing, partners: `member-profile.functions.ts`, `redesign-profile.functions.ts`, `profile-social*.ts`, `share-crews.server.ts`, `partners*.ts`, `member-goal.functions.ts`, `lifts.functions.ts`, `new-discover.functions.ts`, `new-plan.functions.ts`.
- Streak bookkeeping: `rest-days.functions.ts`, `streak-freezes.functions.ts`, `nudge.server.ts`, `trial-ended.server.ts`, `hooks/auto-miss.ts`. Auto-miss: investigate and report only whether it marks missed days after a pact ends; no change in this draft.

## Technical details
- Pure rules in `src/lib/pact-cycle.ts` (already has `pactLastDay`, `isPactDone`, `daysShownUp`): add `pactPhase(today, start, duration)` returning running / last_day / over, the card copy builder, and `activeTodayCrews(crews, today)`. Today comes from the member's timezone via streak-rules; start falls back to the created date and duration to 30, matching the database.
- One shared filter helper used by every "will change" place so they cannot drift.
- Server returns per pact-over crew: name, duration, start, last day, distinct check-in days within the pact, owner first name, isOwner.
- New `PactCompleteCard` in `src/components/home/`, rendered by `TodayCard`; Renew reuses `NewNextPact` / `startNextPact`, End reuses `endCrew` behind a confirm sheet.
- Tests: phase on the day before / last day / day after, timezone edge, start fallback, days shown up (dedup, outside days excluded), filter drops over crews and keeps last-day ones, owner vs member buttons, copy.
- No migrations, no data changes, no seed.sql, no public/qa, and src/integrations/supabase/types.ts is not regenerated.
- AGENTS.md line: "A crew whose pact is over (member-local today after start + duration - 1) is left out of Today, the composer and reminder pushes via the pact-cycle helper, but is not ended. Why: ended_at alone kept finished pacts counting as active."

## Checks
At 390px with this draft's test data: pact-over crew shows the card and is gone from counts and composer; owner sees both buttons, a member sees the Ask button (opens crew chat) and the owner-only line, with no "Go again?"; a last-day crew shows "last day today"; Renew and End flows work. Test rows removed afterwards.
