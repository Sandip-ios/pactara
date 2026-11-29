# Stop new accountability-partner pairs

Goal: nobody can join the partner queue or form a new pair, in classic or the new version. Nothing leads to a dead end. The one waiting member's data, existing crews, solo groups and check-ins stay as they are.

## 1. UI entry points today

| Where | File:line | What it does |
|---|---|---|
| Signup "How do you want to stay accountable?" | `src/routes/signup.tsx:750` (option), `:197` (partner step list), `:285-286`, `:332-342` (`goToPartner` → `/partner?solo=`), `:427-440` (creates solo group), `:472-478` (tracks `find_partner_selected`) | "Find me a partner" makes a solo space, then sends to `/partner` |
| Signup resume | `src/lib/signup-resume.ts:7-9` (`method: "partner"`, `onPartner`) and `signup.tsx:235` | Reopening the app mid-signup returns to the partner screen |
| Cold launch | `src/lib/launch-route.ts:51` (`signup-partner`), `:54` (`partnerPending`); `src/routes/index.tsx:21-22, 29-30`; `src/lib/launch-start.ts:95, 108-113` | Sends to `/partner` |
| Partner screen | `src/routes/_authenticated/partner.tsx` (search call `:155`, accept `:69`, rematch `:70`, waiting screen `:344-410`) | Starts the search, accepts, asks for a new partner |
| Home banner | `src/components/PartnerBanner.tsx:17-37`, mounted at `src/routes/_authenticated/home.tsx:495` | "Finding your partner", "Ready for a new partner?", "Want us to find you another partner?" all open `/partner` |
| App shell redirect | `src/routes/_authenticated/route.tsx:65-94` | Pending match not accepted → forced to `/partner` |
| Pushes that open `/partner` | `src/lib/partners.server.ts:212-217` (match found), `src/routes/api/public/hooks/auto-miss.ts:28-50` (match expires soon) | Tap → `/partner` |

Not entry points (only read partner state to label a group, e.g. "You + Maya"): `home.tsx:172-175`, `groups.$groupId.tsx:68-84`, `notifications.tsx:79-81`, `YourCrewsSheet.tsx:40,92,150`, `NewCrewScreen.tsx:106,138`, `NewCrewsScreen.tsx:33,61`, `pact.$groupId.tsx:63-98`, `src/lib/group-display.ts`. No partner entry point exists in the new-version screens; they share signup, Home and the shell with classic. `DesktopLanding.tsx:548` "gym partners" is marketing copy, unrelated.

## 2. Server paths that match or pair

- `findPartner` (`src/lib/partners.functions.ts:157`) → `searchForPartner` (`src/lib/partners.server.ts:128-239`): claims a waiting row, inserts `partnerships` (`:176-186`), or upserts the caller into `partner_queue` as waiting (`:222-235`). This is the only place queue rows and pairs are created.
- `acceptPartnership` (`partners.functions.ts:169-278`): turns a pending pair active, creates a `kind: "partner"` group and members, folds solo groups in via the `merge_solo_into_partner` RPC (migration `0019`).
- `requestNewPartner` (`partners.functions.ts:280-305`): ends the pair and puts the other person back to `waiting`, which re-enters matching.
- `getPartnerState` (`partners.functions.ts:53-150`): read, but can end a broken pair and mark the queue row `removed` (`:107-120`).
- Cron: `auto-miss` hourly hook sends the "expires soon" push only; it creates nothing. No edge function, trigger or other RPC matches people (migrations `0018`, `0019`, `0021` only define tables, the merge RPC and delete cleanup).

## 3. The waiting member today

Live data: one `partner_queue` row, `waiting` since 5 Oct 2026, with a solo group. Pairs: 5 expired, 1 ended, and 1 marked `active` that has no group (stale, so not a live pair; `getPartnerState` already ends it the next time either person opens the app).

What they see now: Home shows the "Finding your partner" banner; tapping it opens the waiting screen with "Keep using Pactara" and "Invite someone instead" (invites into their solo group). They check in to their solo group normally. A match could still happen the moment anyone new taps "Find me a partner".

If matching stops: nobody new joins, so they are never matched. Without UI changes they'd see "Finding your partner" forever, which is a dead end. With this plan the banner and the waiting screen go away; they keep their solo group, streak and check-ins and land on Home. Their queue row stays `waiting`, untouched.

## Proposed change (smallest)

Server
1. `findPartner`: stop calling `searchForPartner`; return `{ matched: false, retired: true }` without writing anything. `searchForPartner` itself refuses (early return) so no other caller can pair.
2. `requestNewPartner`: refuse (no queue reset).
3. `acceptPartnership`: refuse to activate pending pairs ("This match is no longer available", the wording it already uses). Zero pending pairs exist, so nobody is affected.
4. Delete the "match expires soon" block in `auto-miss.ts:28-50`.
5. `getPartnerState`: report `none` for a waiting queue row (no write), so nothing shows "Finding your partner". Keep the stale-pair cleanup as is.

Signup
6. Remove the "Find me a partner" option. With one option left, skip the method step: everyone without an invite goes the "Bring my people" route (steps become `SHARED_STEPS + commitment, group, ...`). This removes the "How do you want to stay accountable?" question rather than showing a one-choice screen.
7. A saved resume with `method: "partner"` is read as `people`; `onPartner` resumes are ignored.

Launch and shell
8. `launch-route.ts`: drop the `signup-partner` and `partner` destinations (`signupResume.onPartner` falls to plain signup; `partnerPending` removed). `index.tsx` drops those cases; `launch-start.ts` stops calling `getPartnerState`.
9. `_authenticated/route.tsx`: remove the pending-match redirect and the `getPartnerState` call.

Screens
10. Remove `PartnerBanner` from Home and delete the component.
11. `/partner` becomes a redirect to `/home` (keeps old push taps and bookmarks working). Delete the screen body.

Kept as is: partner group labels ("You + Maya") and the partner pact wording, since past partner groups still render; all tables, the waiting row, solo groups, crews and check-ins. No migration.

Tests
- `launch-route` tests updated: no partner destinations.
- New small test: signup steps without invite never include a partner path; a `partner` resume maps to `people`.
- Server test: `findPartner` writes no queue row and creates no pair.

## Optional ideas
- Later cleanup: mark the waiting row `removed` and end the stale `active` pair, then drop the partner tables and code when partners become crews of 2.
