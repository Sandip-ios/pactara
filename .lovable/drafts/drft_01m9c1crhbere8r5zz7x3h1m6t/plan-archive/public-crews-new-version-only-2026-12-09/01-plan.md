# Public crews (new version only)

Pactara-run crews anyone can join instantly, with no member cap, no pact, no crew streak and no crew-wide pushes. Regular crews and classic stay exactly as they are.

## 1. Data (one schema-only migration, no rows)
- `groups.is_public boolean NOT NULL DEFAULT false`.
- Guard trigger in the same style as the existing groups guards: only the service role may set or change `is_public`.
- `join_public_crew(_group_id)`: refuses unless public, not ended, kind `group`, no block either way with the owner, account not banned. Already a member returns success. Inserts membership with `pact_signed_at = now()`, so no pact gate and no "made the pact" notification.
- The 8-member checks in `request_crew_join` and `decide_crew_join_request` (today a hard-coded `>= 8`) and the invite join path apply only when `is_public` is false. Invite links to a public crew join instantly.
- Confirm posts, comments, cheers and chat stay member-only in the database rules and server functions; add a test that a non-member gets nothing.

## 2. Shared rules
- Every `MAX_GROUP_MEMBERS` check (invite-resolver, crew-join, crew-join.server, crew management) goes through one helper: cap only when not public.
- `crewAccessLabel` gains the public case (globe, "Public"), winning over discoverable.
- One pure helper decides which crew pushes are allowed: public crews skip "X checked in", "X of Y are in", nudges and crew-streak pushes; cheers, comments, replies and mentions still send. Used by every push path that sends those.
- Crew streak is not computed for public crews anywhere.

## 3. Discovery and signup
- Find a crew and the signup "Join a crew" list: public, not-ended crews always included and listed first.
- Public card: cover face tile, name, "Public · {n} members · daily", green "{n} check-ins this week", solid purple "Join" that joins and opens the crew. Private cards keep "Ask to join".
- Lead copy when a public crew is listed: "People here notice when you skip. Join a public crew right away, or ask to join a private one."
- After joining, the in-crew goal sheet opens, as for approved joiners.

## 4. Not-joined view
- Same header, no switcher chevron, "Join crew" (plus icon) and Share, no tabs.
- White card "Join to see posts and chat" / "{n} people are getting ready here. Joining is instant, no approval needed." over a blurred, non-interactive preview made of placeholder shapes, never real posts.

## 5. Inside a public crew
- Header meta: globe + "Public".
- Posts: day header reads "{n} in today".
- Today: "{n} checked in today" (28px/800), overlapping faces with "+N", the viewer's line and personal streak chip; "RECENTLY CHECKED IN" newest first, 3 to 5 rows (avatar, first name, "In at 7:42 am", Cheer, thumbnail); "See all {n}" opens the full list. No crew streak, nudges or "everyone needs to be in" copy.
- Owner settings: "MEMBERS · {n}" without "of 8", discoverable switch hidden. Leave, remove and report unchanged.

## 6. Tests and checks
Cap only for non-public; join_public_crew (public only, idempotent, pact skipped, blocked refused); public listed first; crewAccessLabel public; push suppression; non-member cannot read posts or chat. Full suite and typecheck, then 390px checks of the four mock screens with example crews in this draft only, removed afterwards. `types.ts` changes only through the migration's regeneration.

## Technical details
- Files: new migration; `invite-resolver.ts`, `crew-join*.ts`, `crew-management.functions.ts`, `crew-cover.ts`, `notify.server.ts`, `nudge.server.ts`, hooks `streak-risk`, `evening-reminder`, `widget/nudge`; new-version crew page, Find a crew, signup crew list, Today/Posts, crew settings.
- First build step: locate where "X of Y are in" and crew-streak pushes are sent and where bans are stored.
