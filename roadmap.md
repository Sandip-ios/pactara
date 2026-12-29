# Setup: last screen matches the week page
- [x] `PayoffScreen` rebuilt on the Your week cards (view only, seven days from today, pinned button); real week loaded from the save onward, fallback from the save's reply; sample states at `/plan-setup-demo?payoff=`.
- [x] Real flow checked at 393 and 320 from /plan-setup and the signup plan step, and compared with /my-week. Temporary draft data removed. Not published.
- Reported, not changed: a split day lists its two warm-ups first, then back moves before chest moves (pick order). Not checked: a real iPhone (status bar text colour, overscroll).

# Faster launch and Home (draft "Speed: faster app launch and Home")
- [x] Launch starts prefs, goal/pact checks and the right Home's data and code together (per-account version memory, prefetch only); feed returns each post's workout and meal in one request; exercise catalog kept on the device; watchdog reloads only when stuck; PostHog and non-Inter fonts load after the first screen; each Home, sign-up and chat out of the first download; libraries in their own stable files.
- [x] Measured before/after on a production build (5 Mbit/200 ms and 1.5 Mbit/400 ms, CPU 4x, cold and warm). New tests for prefetch keys, goal/pact priority and the watchdog. Temporary member, crews, feed and catalog removed; no migrations, seed or QA files; not published.
- [ ] Not built, described to the owner: showing the last seen Home from the device (crew data carries 1-hour photo links), a trimmed exercise catalog, preloading Home's code from the page itself, moving the remaining route-file exports (check-in mood list, public profile frame, admin section).
- [ ] Unmeasured: a real iPhone, the live network path to the database, and the classic Home's timings.

# Plan your workouts and meals (new signup)
- [x] Pass 1, foundations: 41 photos in public/plan-setup, split rules (`training-split.ts`), split workout builder, `training_splits` table (migration 0192), `savePlanSetup` / `getMyTrainingSplit`, daily workout and 7 AM push wiring, tests. No screens, classic unchanged.
- [ ] Pass 2, screens: waits on the owner's next message.
- Known from pass 1: Arms with no equipment for a beginner can't be built; a Mobility day shows 20 min because workout times are 20/30/45/60 only.

# Instagram import cache refresh
- [x] Refresh missing/older result versions using the stored scrape/video when present; do not charge the hourly limit for refreshes; drop fills based on outdated results across open, screenshot and save paths.
- [x] Focused cache/import/rate-limit tests: 49 pass; typecheck/build clean. Full suite: 2877 pass, 14 existing word-filter failures (this draft has zero configured blocked terms). No UI, example data, QA folder or publishing.

# Check in sheet redesign
- [x] Move video check-in and Build a workout into the two approved grouped sections; preserve plan, video, build, edit and start actions.
- [x] Add pure recency ordering, four-workout preview and expansion-label rules with focused tests.
- [x] Verify 0, 3 and 9 saved workouts at 390px and 440px, including expansion and collapse; no data/schema files, QA folder or publishing.

# Discover redesign (new version only)
- [x] Four tabs (For you, Plans, Meals, Workouts), hero pair, muscle tiles, plan rows, meal grid, community workouts; header search button opens the same search; tab and per-tab scroll remembered.
- [x] Bottom bar hides on scroll and a solid band covers the status bar. Hero rules pure in `discover-for-you.ts` with tests.
- [x] Signed-in 390px check of every hero state, order, links, tags, chips, tab/scroll memory, search, viewer and Start with temporary example data, all removed. Full suite: 2720 pass, 14 existing word-filter failures. No migrations, seed, generated-type or QA-file changes; not published.
- Left out for lack of data: a weekly popularity signal (only all-time starts exist, so the numbered rows are titled "Top plans" and appear only when three plans have starts) and push/pull/full-body tags on shared workouts (tiles open today's workout for that group instead of a filtered list).

# Native iOS check-in camera with live filters (build 1.6)
- [x] Local plugin `native-plugins/pactara-camera` (Swift, iOS 15+), added to package.json and `includePlugins`; IOS.md has the 1.6 steps and the phone checklist.
- [x] New-version camera screen uses it when available, else today's web camera and review step; web-side tests added.
- [ ] Waits on José: first Xcode build and the phone checks in IOS.md ("Native build 1.6"). The Swift has never been compiled or run.

# Public crew participant and Posts fixes
- [x] Hide pending/nudge and quiet status-only feed entries for public crews only, including classic/new Home, crew and profile nudge surfaces. Real social-post-only days remain visible.
- [x] Exclude the public owner from rosters, counts, discovery/previews, share/chat/settings avatars, Today, celebration, profile switchers and feed reads; preserve stored ownership/membership authorization. Schema-only 0184 aligns status RPCs and Home counts; original generated types restored from origin/main.
- [x] Real signed-in 390px public Posts contains only the member's check-in, header says 1 member and Today says 0 checked in despite owner's check-in; private Posts retains owner, Nudge and missed/rested summary. All temporary users, crews, content and subscription removed; no seed, production data or QA-file changes. Final related suite: 233 pass across 19 files; full suite: 2450 pass, 14 pre-existing word-filter failures (draft has 0 configured blocked terms). Preview typecheck/build clean; not published.

# Crews tabs redesign (new version only)
- [x] Build session tabs, cover/face rows, public carousel, private rows and both See all pages.
- [x] Real signed-in 390px single/multiple public, five-private cap, See all, Full last, private Requested, public Join and own-list readback, session return and member exclusion verified; 500px has no page overflow. Temporary crews/members/requests cleaned. Full suite: 2360 pass, 14 pre-existing word-filter failures with no configured blocked terms; preview validation clean. Post unread line omitted: only chat unread exists. No migrations, seed/type changes or publishing.

# New-version Make the pact
- [x] Shared pact data, signature and entry flow; new-only signing/confirmation and ref-driven accessible swipe.
- [x] 3 swipe-rule tests pass; full suite: 2339 pass, 14 existing unconfigured word-filter failures. Preview typecheck/build clean. Real 390px short swipe/reset, signing, explicit entry, signed reload, error/retry, keyboard activation and reduced motion verified; classic branch unchanged. Temporary crew/member removed. No migrations, example-data or generated-type changes; not published. Physical iPhone haptics/VoiceOver remain device-only checks.

# Crew cover release fixes
- [x] Production-safe private bucket provisioning through Storage API before first owner upload; leave 0175 untouched. Bucket SQL is prohibited by the migration tool.
- [x] 0176 schema-only service-role clear guard and atomic crew report review, file deletion and retry safety.
- [x] 38 focused tests pass; real owner upload → founder Remove content → crew no-cover read verified; file deleted, crew/owner/members preserved. Storage-failure and concurrent-path rejection checks pass. Temp data removed; no UI source, example data or generated-type changes; not published.

# Crew cover follow-up
- [x] Compact Chat and sticky Posts/Today header, bright-cover fade, solo actions.
- [x] Owner menu, member report flow, upload overlay and same-photo Retry.
- [x] 31 focused tests pass; signed-in upload failure/Retry, owner/member menus, solo header, sticky tabs, saved chat and founder name/about/cover report preview verified. Temporary data removed; data/types/classic unchanged; no migration or publishing. Native status-bar and keyboard need device verification.

# Crew cover and header (new version only)
- [x] Schema-only cover field and private owner-managed storage; example data and generated types unchanged.
- [x] Cover header, shared photo picker, owner menu, Posts/Today/Chat, cover/face thumbnails and new-only emoji removal.
- [x] Signed-in 390px upload/reload/member-read/change/remove, Find cover, Invite/Chat/Today links and 47px top/34px bottom simulated safe areas verified. Uploaded JPEG is 1600px wide; replaced/removed files deleted. All temporary accounts/crew/storage removed. 13 focused cover checks pass; full suite 2310 pass, 14 pre-existing unconfigured word-filter failures. Preview typecheck/build clean; native status-bar/picker need device verification. No publishing.

# Solo 9 PM check-in reminder
- [x] Reuse the hourly streak-risk run and shared evening claim for eligible solo members, with exact approved copy and no crew behavior changes.
- [x] Added focused eligibility and duplicate-send tests; 20 focused tests and typecheck pass. Full suite: 2,271 passed, 14 known blocked-word setup failures. No real pushes sent.
- [x] Source update is schema-only, with no example data, QA files or publication.

# Solo review fixes
- [x] Align solo posting eligibility with member-local counting pacts in server and RPC, preserving crew history; schema-only migration, types unchanged.
- [x] Show all seven celebration days; all seven weekday helper cases pass, Saturday display checked at 390px on the real celebration using a response-date fixture.
- [x] Finished-pact member recorded and posted via fake camera, saw 1-day celebration and Home personal streak beside the unchanged finished-pact card. Widget returned no counting crews and 1-day streak. Regular crew upload/post and crewmate playback passed. 74 focused tests passed; three temporary accounts, two groups, widget tokens and 10 media files removed; no settings changed.

# Solo video uploader fix and E2E check
- [x] Solo videos/posters upload under the member UUID/solo folder; crew paths unchanged; upload errors distinguish permissions, format, size and network failures. Schema-only storage policies, existing types restored unchanged.
- [x] Real 390x844 signup with Not now, just me; fake-camera five-second recording; locked Just me chip; enabled Check in; successful solo post and 1-day celebration. Weekday labels share one baseline; Invite a friend opens /new-pactara (Name your group). Home reads the personal streak and own solo card; its capture includes the existing Workout Match introduction.
- [x] Follower access to shared solo videos fixed (ended-crew read guard skipped solo rows; solo save read birthday with the member's client and forced sharing off). Verified at 390px: follower plays with sharing on, not with it off, non-follower sees nothing, crew upload and crewmate playback unchanged.
- [x] Celebration taps: Join a crew → Crews, Not now → Home, Invite a friend → Name your group. Temp accounts, crew, media and signup flag removed.
- [x] Temporary signup/privacy accounts, posts, daily rows and storage removed; new-signup setting restored; no example-data changes or publication. Six path/error tests pass; preview build clean.

# Ended pacts: owner-approved fixes
- [x] Remove pact-over crews from the iPhone widget with the shared pact-phase rule.
- [x] Keep nightly missed-day decisions inside the pact, including renewed-pact starts; preserve all existing rows.
- [x] Count distinct check-in days across the full finished-pact window, without the 120-day lookback.
- [x] Focused rules and typecheck pass; full suite: 2,225 passed, 14 known blocked-word setup failures. No temporary accounts or content remain; no migrations, generated types, example-data changes, QA files or publication.

# Full 5-second check-in recordings
- [x] Start the recording clock on MediaRecorder's start event with a one-second fallback; add a 400 ms new-version tail while preserving classic manual-stop limits.
- [x] Five focused timing tests and typecheck pass; full suite: 2184 passed, 14 pre-existing blocked-word failures from unconfigured draft terms. Simulated 450 ms recorder delay held the visible countdown at zero and stopped 5400 ms after capture start; no browser errors, physical iPhone encoder duration unverified. No seed/migration changes or publication.

# Workout Match announcement
- [x] Schema-only atomic claims/private tickets and published-only delivery guard; no seed data or draft sends.
- [x] Exact announcement copy, shared new-version rule, Match/push/account eligibility, local window and December 9 at 13:04 UTC cutoff.
- [x] 21 announcement tests pass; captured QA first run: only new with push, second: nobody. All temporary data removed. Full suite: 2171 pass, 14 existing blocked-word failures; preview validation clean. Commit without publishing.
- [x] Record guarded hourly schedule configuration in 0162; renumber claims/dispatch to 0160/0161 with a reserved 0159 gap; migration-history check passes. Publishing after acceptance activates the next eligible hourly run. Early-stop instructions are in ANNOUNCEMENTS.md.
- [ ] Merge dependency: accept feature intros (0159) first, then refresh this draft to retain its real journal entry and link 0160 to its snapshot before accepting this draft. The other draft's metadata is not available here.

# Workout Match: Full gym equipment preference
- [x] Apply Full gym scores in main picks, warm-ups and swaps, preserving coverage and home equipment.
- [x] Test all six focuses at 20/30/45/60 minutes, level fallback and kettlebell-only behavior.
- [x] Recapture four scrolled exercise-list JPEGs; remove temporary draft data; no seed/migration changes; do not publish.

- [x] 103 focused tests pass; 288 real-catalog gym matches avoid alternate tools; all 72 home-tool combinations are unchanged; four 390x844 full-list JPEGs verified; temporary catalog/member data removed.

# Workout Match: everyday exercise popularity
- [x] Add code-only staple/common/niche tiers for the exercise library, with common as the default and no data changes.
- [x] Apply popularity after coverage/variety in deck building, warm-ups and swap ordering; keep niche-only parts available.
- [x] Add full-gym niche avoidance and niche-only regressions across the requested focuses and times.
- [x] Add pull-45-card1.jpg and legs-30-card1.jpg to public/qa/match2 using temporary draft data only.
- [x] Run typecheck/full tests, remove temporary data, list the niche IDs for owner review, and do not publish.

# Workout Match: swipe smoothness + full biceps
- [x] Reproduced all 12 original 30-minute Back & Bis decks with the complete catalog: reverse-grip compounds covered brachialis on paper, while the shared curl variation group kept hammer/reverse curls out.
- [x] Moved swipe/under-card visuals to refs + requestAnimationFrame; direct drag paints, flick, cancel, button fly-out, rising next card and reduced motion browser-verified at 390px.
- [x] Required grip-specific brachialis coverage plus long/short heads before remaining slots; 24 focus/time/equipment combinations plus fallback and honest coverage pass in the 47-test focused file.
- [x] Saved five binary 390x844 JPEGs in public/qa/match2. Scripted 4x-CPU drag: before 16.90ms average/33.30ms worst; after 16.67ms/16.80ms. Full suite 2094 passed, 14 known blocked-word setup failures; typecheck clean.
- [x] Removed the temporary member, setup/history and all 710 temporary catalog rows; zero auth users/catalog rows remain. seed.sql and migrations unchanged; not published.

# Workout Match QA review fixes
- [x] Stable compound-first working sets across deck/save/start; activation-only warm-ups; selected-time regression checks. The old capture script switched 30 to 45 after its time screenshot; actual selected-time flow is correct.
- [x] Focus-based shortage title and existing zero-match action guard verified; real next card under swipes; swapped row scrolls clear of the toast; new exercise headers use actual target parts rather than the picker's Core fallback.
- [x] 156 affected tests pass; refreshed all eight 390px JPEG/base64 pairs from one 30-minute run. Browser-only catalog examples used stored illustrations; real save/swap/Undo/reload verified with no page errors. Temporary member and owned test workouts/history removed; seed.sql and migrations untouched. Saved-workout duration estimation and physical-device touch behavior remain unchanged/unverified.

# Workout Match (draft "Workout Match: swipe to find today's workout")
- [x] Setup (equipment, level, goal), daily focus + time, ~2.5s loading, swipe deck with undo, Match screen, end of deck, not-enough-matches card; Home entry card under Today.
- [x] Pure builder/grid/deck rules with 17 tests; owner-only setup + history tables (schema-only migration, no rows).
- [x] Swap in on your own workouts (same part + your equipment), row highlight and Undo toast; new workout-page hint.
- [x] Signed-in 390px check with temporary exercises (removed): setup, focus, time, loading, deck, skip/undo, drag-to-match, save, resume, end of deck, Home card, swap. Full suite: 2060 passed, 14 known word-filter draft-data failures.
- [ ] Ready-made Pactara workouts are not mixed into the deck yet (optional in the plan).
- [ ] Real-device swipe feel and real exercise images unverified (draft has no exercise catalog).

# Muscle parts search corrections
- [x] Require matching parts and exclude cardio/stretching; catalog-only migration clears neck/yoga and named invalid tags, with no example/test rows.
- [x] Preserve ranking within single-part/multi-part groups; search thumbnails load eagerly with peak-image/initials fallback; name sheet shows exercise count only.
- [x] 58 focused tests pass; signed-in 390px Legs filtering, Short head order/count and loaded Zottman image verified with no page errors; 05/11/14 JPEG quality-80 base64 copies recaptured and viewed. Temporary exercises/account removed; db/seed.sql restored byte-exact; preview build OK; no publication.

# Discover exercise sheet touch scrolling
- [x] Isolate exercise/chooser scrolling from drawer dragging and pin the exercise action outside content. Signed-in iPhone 13 touch emulation at 390x844 and 390x664 reached all seven steps above the footer and the 25th saved workout; both handle swipes closed their sheet with no page errors. Temporary member/exercises/workouts removed, original example-data file restored. Physical iPhone verification remains for the owner.
- [x] Full suite run: 2004 passed, 15 unrelated draft-data failures (14 word-filter checks with no configured blocked terms and one missing lower-trap exercise catalog check); preview validation clean. No publishing.

# Plan workouts count on Workout done
- [x] Share atomic, owner-scoped plan-day completion between workout finish and optional check-in; require finished-session or check-in evidence, one count per run/week/day.
- [x] Store finished logged sessions as completed; retain discard behavior and optional proof linking. The existing interrupted set-save transaction risk remains outside this rule change.
- [x] Refresh plan/Home/widget completion; Home/widget select the actual finished day, and both Discover versions reuse the existing final-plan celebration.
- [x] Automatic typecheck/build clean; 19 focused checks pass. Full suite: 1948 passed, 14 preexisting word-filter failures (this draft has no configured blocked terms), left unchanged. Signed-in 390px finish/Not now/history/progress/Home/widget/final-dialog flow verified. Temporary member, subscription, crew, exercise, plan, sessions, sets, completion and widget-token rows removed; db/seed.sql unchanged, schema-only migrations contain no example/test rows, no publication.

# Native build 1.5 (6): badge, Can't connect screen, iPhone widgets
Web side and native files done in this draft; the App Store build is José's Xcode work (native-assets/ios/README.md, first section).

- [x] App badge add-on: `@capawesome/capacitor-badge` in includePlugins (14 plugins with the widget bridge); server badge push kept as backup.
- [x] "Can't connect" screen: `server.errorPath` → native-shell/error.html (one automatic retry, then Try again); web boot watchdog unchanged.
- [x] Widget data: revocable `widget_tokens` (hash only), GET /api/public/widget/today, POST meal-eaten / nudge / revoke; pure state rules + tests; token issue on sign-in, revoke on sign-out, deleted with the account.
- [x] Widget extension source (small, medium, lock circular/rectangular; Edit Widget crew picker; Ate it and Nudge App Intents; offline "Updated <time>"), `@pactara/widget` bridge plugin, running-workout snapshot, reloads on saves/background, one-time add-widget sheet on new Home.
- [x] Approved boards saved and rendered: native-assets/ios/PactaraWidget/design/widgets.{py,html}.
- [ ] José: build 1.5 (6) in Xcode per the README and test on a real iPhone (Swift can't be compiled here).
- [x] Widget "streak at risk" switches at max(member's reminder, 6 PM) local, never before 6 PM (9 AM default → 6 PM, 8 PM → 8 PM).

# Crew Chat keyboard header fix
- [x] New Chat-only visible viewport column and embedded flex layout; preserve standalone chat and Today/Posts scrolling. Add viewport geometry tests.
- [x] Signed-in 390x844 closed/open keyboard captures saved only to public/qa/chat-kb; header at visual viewport top, latest message pinned, composer at visible bottom, Today/Posts scrolling preserved. Full suite: 1881 pass, 14 unrelated word-filter database failures (also reproduced in isolation); three viewport tests pass and preview validation clean. Temporary member/crew/messages/subscription removed; no seed or migration changes, no publication.

# Approved Terms and confirmation capture
- [x] Replace Terms exactly, preserve LegalPage, update Terms/Privacy titles only.
- [x] Recaptured confirmation on actual NewHome/SocialPostCard through report controls with browser-only fixtures; captured and viewed Terms top and sections 5/6 at 390x844/2x. Approved text exact, 17 headings, 12 bullets, bold refund sentence and all 3 mailto links verified. Full suite: 1781 passed across 167 files including database checks. Temporary harness removed; zero accounts/profiles/reports remain. No publication.

# Safety reports: alerts and 24-hour review
- [x] Add insert-triggered per-report private alerts, independent channel failures and delivery logs; resolve push owner from REPORT_ALERT_USER_ID. Correct new-feed report wrapper to use authenticated caller_on_new_version rather than service-only is_new_version_user.
- [ ] Push activation awaits owner adding REPORT_ALERT_USER_ID in Project Settings; email sending awaits a verified sender domain and built-in email setup. No provider or secret added, no real alerts sent.
- [x] New-feed caption/first photo or explicit video poster previews sign from posts; classic previews use chat-photos. Founder removal handles both comment tables and follows existing hard-delete semantics, preserving report rows. Missing content/current membership actions hidden, invalid actions rejected. Person/classic post/classic comment/social post/social comment removals and dismiss tested. Crew Report currently links to Support, and social comments currently have no report control; left those existing entry points unchanged.
- [x] Full suite: 1781 tests across 167 files passed, including database tests; automatic typecheck/build clean. Real signed-in report submission and founder queue/removal verified at 390x844/2x, zero browser errors; reviewed public/qa/report-confirmation.png, report-new-feed-preview.png, report-after-remove.png. Temporary members/reports/media and browser QA route removed; terms.tsx and db/seed.sql unchanged; no publication.

# Approved privacy policy replacement
- [ ] Hide every calorie and macro number from signed-in members under 18 across all meal surfaces through the shared nutrition-visibility rule; preserve signed-out catalog pages and no-birthday behavior.
- [ ] Delete owned workouts and original shared-workout snapshots on account deletion; clear deleted-author links and copied names from other members' saved workout and meal copies; add database regressions.
- [ ] Replace privacy page content with the approved text, the exact private-profile rewording, November 29, 2026 date, and required Website visits disclosure after re-verifying every claim.
- [ ] Run the full suite including database tests; capture and inspect pp-1-top.png, pp-2-section4.png and tn-1-teen-mealplan.png at 390x844 @2x; remove temporary data, confirm example data is unchanged, and commit.

# Privacy policy update: five data-protection fixes
- [x] Delete account-owned storage objects, hidden posts and old crew join requests without blocking account deletion; retain and document audit/report fields.
- [x] Make signed-out private-adult profiles and follows pages generic, with generic preview cards and noindex.
- [x] Enforce the 13+ birthday rule in the database and require a birthday before public visibility.
- [x] Restrict legacy workout quiz answers to the owner.
- [x] Add noindex to shared workout links and hide private/under-18 owner identity.
- [x] Full suite: 1764 tests across 163 files passed, including database tests; typecheck and preview build clean. Reviewed pv-1-private-profile.png, pv-2-private-og.png and pv-3-workout-private-owner.png at 390x844 @2x. Temporary private member, custom exercise and share link deleted; draft has zero auth users/profiles/storage objects. privacy.tsx and db/seed.sql unchanged; no publication.

# Check-in meal row matches Post
- [x] Share the empty and attached meal row between Post and Check-in without changing other compose UI.
- [x] Captured and reviewed ci-1-empty.png, ci-2-added.png and ci-3-post.png at 390x844/2x using browser-only fixtures; no database or seed writes. Check-in Add/Remove verified; attached cards have identical text, #FFEDE0 fill and 14px radius.
- [x] Full suite: 1744 tests across 161 files passed, including database tests; typecheck and preview build clean. Temporary browser route removed; no database or seed writes used for captures.

# Profile tabs: plans inside Workouts and Meals
- [x] Combine own/member tabs and current meal-plan summaries without data writes.
- [x] Full suite: 1594 passed, 114 database tests skipped to honor no writes; automatic typecheck/build clean. Reviewed public/qa/pt3-workouts.png, pt3-meals.png, pt3-empty.png at 390x844/2x with Inter loaded. Browser-only own/member combined tabs, legacy Plans link, empty sections, delayed dual-query loading and flag-off verified. No database/seed writes; existing launch-screen hydration warning remains outside scope.

# New-version trial offer + 2-day trial reminder
- [x] New-version intro offer, eligibility skip, trial fields from the RevenueCat webhook, reminder hook with once-per-trial claim. 1641 tests passed; WebKit 2x checks at 390x844 and 375x667; hook tested with temporary trial rows (deleted).
- [ ] Schedule the hourly trial-reminder job after the draft is accepted (draft backend can't create scheduled web calls).

# New signup Start a crew: signed creator handoff
- [x] Automatically sign the new-signup creator server-side at crew setup and on resumed Notifications; preserve skipped optional goals as blank to avoid the classic goal gate. Classic signup, pact page and trial offer unchanged.
- [x] 1622 tests passed; preview validation clean. WebKit 390x844/2x verified both Notifications actions, filled/skipped goals, signed DB timestamp at creation unchanged on retries, no pact/goal destination, active crew on Home, trial once then absent on reload, and exclusion from unsigned-pact reminder query. Recaptured ns-24; temporary accounts/crews deleted and flag off. Clean repeat had no page errors; no publication.

# Phase 7 screen 4: Profile privacy
- [x] Layout follow-up: fixed 2px card borders, requested short-screen title/spacing and 10px inner gaps. Fresh WebKit screenshots recaptured; card/text/icon rectangles identical across selections (0px shift). At 375×667 note ends y=553.22, footer begins y=563, Continue begins y=575; content scrollHeight/clientHeight both 481, so no scrolling or overlap. Full suite 1590 passed and typecheck clean. Temporary member/profile removed. Not published.
- [x] Add private-by-default choice, atomic save/completion, new-app backfill and adult-only step re-evaluation after birthday.
- [x] Full suite 1590 tests across 145 files passed; typecheck and preview build clean. WebKit verified adult private/public save/readback/reload, offline inline error/retry, Back to intro/birthday, in-flow 16-year-old skip and server-forced teen privacy. Temporary member deleted; zero profiles remain. No real users changed.
- [x] Reviewed WebKit 2× captures pv-01-default.png and pv-02-public.png at 390×844, pv-03-se.png at 375×667 in public/qa. Continue stays pinned and short-screen content scrolls clear of it. Not published.

# Phase 7 screen 3: Birthday
- [x] Add birthday-only-when-null step, stable progress/back/resume, accessible date wheels and existing profile save/privacy rules.
- [x] WebKit iPhone 14 at 390×844/2×: reviewed all four public/qa/bd-* captures against the design; keyboard and scroll-snap selection, disabled untouched Continue, save/error recovery, Home/readback/reload, three-step and two-step progress/Back and teen privacy verified. At 375×667 Continue is visible and Why we ask scrolls above it. Temporary member and profile removed; no page errors. Full suite 1584 tests across 145 files passed; typecheck and preview build clean. Not published.

# Discover workout quiz in section and emoji centering
- [x] Shared workout/meal section panels only with meal plans enabled; preserved flag-off above-section card/ranking, with no catalog or flag writes.
- [x] All 1563 tests across 143 files passed; typecheck and preview validation clean. Six requested WebKit iPhone 14 captures saved at 390x844/2x and visually reviewed against the approved mock. Real quiz save, Retake prefill, multi-match results, one-match Browse, See plan and plan start/readback verified; FOR YOU only in matched state. Temporary member removed (lookup 404), including owned quiz/plan rows.
- [x] Meal row, active tile, See all hero and search tile centered in WebKit. This draft has no published meal rows, so meal captures used browser-only catalog/active examples from the approved mock; search used browser-only results after the existing search call failed. No example data was inserted. The additional meal-match tile browser check did not reach its saved-answer state; shared layout and matching unit tests pass. Nothing published.

# Create sheet crew label
- [x] Use the shared active-crew query and a pure tested label rule without changing the other row details or navigation.
- [x] Captured and viewed public/qa/cs-one-crew.png and cs-two-crews.png at 390x844; removed all temporary accounts, crews and subscription rows. Full suite: 1255 tests across 135 files passed; typecheck clean.

# Only me comments and cheers
- [x] Audited current Only me UI/RPC/RLS behavior: owner cheers already worked; comments were hidden/rejected, but old comments remained owner-readable and leaving Only me did not re-enable comments. Check-ins have no Only me audience state and were left unchanged.
- [x] Kept cheers independent; hid Only me comment controls/previews/threads, enforced read/write RLS, restored comments on Everyone/Crews transitions and preserved all stored comments without count leaks.
- [x] Added focused pure/database tests; captured and viewed om-only-me.png, om-everyone.png and om-only-me-again.png at 390x844/2x through real audience switches with no browser errors. Full suite 1246 tests across 133 files and typecheck pass; temporary member, post, comment, cheer and subscription removed.

# Home check-in workout PR badge order
- [x] Put New PR directly after the shared workout exercise rows/See all and keep Add to my workouts last on Home, Crews, social posts and the own-post page through their shared card.
- [x] Full suite 1230 tests across 130 files and typecheck pass; recaptured hc-home-other.png and added hc-crew-other.png at 390x844 2x with measured exercise/PR/save ordering and no browser errors; temporary data removed.

# Home check-in social parity
- [x] Reused the Crews check-in social source on Home for cheer names/counts, comments and workout PR flags, including legacy NULL-check-in reactions and multi-crew posts; verified cheer updates in both directions in the browser.
- [x] Added focused pure/database parity tests; all 1229 tests across 129 files and typecheck pass.
- [x] Captured hc-home-own.png, hc-crew-own.png and hc-home-other.png at 390x844 2x in public/qa, viewed them, and removed all temporary accounts and data.

# Following Home default and warming test setup
- [x] Made Following the initial Home tab without adding or changing session tab memory; fresh Home and Home-tab return browser-verified.
- [x] Food-warming database tests create their own missing control row and remove it afterward.
- [x] All 1221 tests across 127 files and typecheck pass; captured home-default.png at 390x844 2x and removed the temporary member and both crews.

# Home empty For you and Following crew card
- [x] Built the For you empty state with the shared suggestions list, existing New post entry and a short Discover URL that opens the existing Discover screen.
- [x] Show the existing Today/crew card only on Following; preserved For you as the default tab and verified both new actions in the browser.
- [x] Added focused tests, captured four 390x844 2x screenshots and removed all four temporary members, both crews and temporary blocks. Typecheck clean; full suite 1218 passed, 3 unrelated food-warming tests failed because the draft has no warming control row (also fails alone).

- [x] Meal plan page /meal-plans/$slug (flag/preview only): overview, day, recipe and groceries views, personal allergy/dislike swaps, start plan and private eaten ticks; 8 QA captures at 390x844/2x, temporary member removed.
- [x] Meal plan groceries: leading clove/word-unit counts and compound ingredient splitting tested; all sections in four Classic Lean weeks scroll-checked (74/77/79/86 clean names), 05/09 recaptured and viewed at 390×844/2x, temporary member/rows removed; 1315 tests across 141 files and typecheck/build pass.
- [x] Meal plan matching: primary diet/swap coverage loaded; own-diet stages first, swaps before dislikes; 112/112 singles and 105/105 pairs pass with no gaps; full suite 1546 tests/142 files passed and automatic validation clean; no UI, flag or data changes.
- [x] Meal plan catalog data: 15 unpublished plans with primary_diet/free_from_with_swaps, server-only catalog.json content (722 recipes, 2100 entries) and integrity test; no UI or flag changes.

# Food search follow-up
- [x] Background-only 25s per-call deadlines and one budgeted retry after 1s backoff; user deadline remains 4s. Seven prior timeout terms all completed in one draft hook run (5.234/5.872/15.421/5.444/6.623/17.810/4.754s), nine new completions, 17/300 total, 283 remaining; read back complete v13 lists. 1219 tests/127 files passed; typecheck/build clean; temporary test terms removed. Production pg_cron/pg_net and published URL confirmed; activation SQL and migration 0120 unchanged.
- [x] Qualifier-set/synonym deduplication, meaningful portions, common meat preparations then raw; recorded tests and rice/chicken/eggs captures at 390×844/2× verified. Temporary member removed; no meal or popularity writes.
- [x] Cache-warm status checked: 39/300 old v12 cached terms retained, 3/300 rebuilt v13 terms (rice/chicken/eggs). No independent scheduler exists and job is stopped; cannot claim it continues after session.
- [x] Generic implied-qualifier duplicates: both calories/protein within 10%, higher tier and plain name; recorded/cache egg sequence verified, 1192 tests and typecheck pass. No data changes.
- [x] Restore cooked/plain ranking and 200/50/6 retrieval, top-25 details; recorded rice/pasta/chicken tests.
- [x] Four-second provider deadline, partial results and Retry; bounded resumable 300-term one-off warmer.
- [x] Replaced session warmer with private-token hook, versioned 300-term progress, SKIP LOCKED/global leases, atomic 300/600 background allowance and staged production activation SQL. Draft hook: 8/300 complete (5 new, 3 reused), 292 remaining, 41.534s; seven partial terms queued. 1210 tests/126 files passed, typecheck/build clean; temporary test terms removed, no owned food/account writes. Ranking/UI unchanged.
- [ ] Production schedule activation awaits owner running scripts/schedule-meal-food-warming.sql after acceptance/publication. Production pg_cron/pg_net confirmed; migration 0120 creates the token row on acceptance, no extra secret setup. Publishing alone does not start warming.
- [x] Full tests/checks: 1190 tests/124 files, typecheck and build clean. Viewed final rice/chicken 390×844/2× captures; first rows 348–374ms, complete warmed lists 365–396ms. Real timeout/Retry verified, temporary member removed; no publication.

# Roadmap
- [x] Food search speed/quality: local-first stable results, parallel USDA with one six-call budget reservation, cancellation, v11, recorded top-five tests for 15 queries; four 390px/2x captures viewed. Local 331–369ms, cache 365–395ms, refreshed search with cached details 1.3–3.2s; fully uncached provider calls 2.4–18.2s, so cold 2–3s target is not guaranteed. 1180 tests and typecheck passed; temporary member removed, provider cache retained, unpublished.
- [x] Empty meal-builder spacing: omit empty list/drag containers and empty Add food top margin, like workout builder. Painted label-bottom to button/card-top gaps both 10px (was 22px empty); verified add/remove and post builder. Retook/viewed 76a/77b at 390px/2x; all 1149 tests and typecheck passed, build OK, no failures. Temporary adult account/recent rows removed; no meal saved or add counts changed; removed QA captures kept, unpublished.
- [x] Composer painted-box correction: removed legacy p6-attached class/overrides, copied workout wrapper and painted-card utilities. Computed-background selection asserts equal 10/16/10/16px insets, 12/8/12/14px padding and 14px radius; screenshot pixel masks confirm 10px top/bottom gaps. Retook/viewed 65u/77e; 1149 tests and typecheck pass, build OK. Temporary data and only this run’s rice add removed; removed QA captures kept, unpublished.
- [x] New post meal spacing only: removed extra top margin; matched workout white-section insets (16px sides, 10px top/bottom), inner padding and 14px radius. Verified signed-in with/without a workout; retook only 65u and 77e at 390px/2x. All 1149 tests passed, typecheck/build clean; temporary account/data and its single rice add removed; removed QA captures kept, unpublished.
- [x] Phase 6 reviewed meal fixes: generic-first USDA search/brands/dedup/real portions, all unit chips/plurals, empty dashes/scoop, copied-meal lines/picker actions, zero-count visibility/list heading, check-in pill/header and Create copy. 41 affected captures retaken at 390px/2x; real USDA search, copy/picker and check-in Add readbacks verified. Temporary members/crew/content/media cleaned; 1115 tests passed twice, no failures/skips, typecheck clean; removed QA captures retained, unpublished.
- [x] Phase 6 verification: 43 captures retained, incorrect editor/loading/post/check-in states recaptured; adult legacy No calories label repaired; live USDA search, meal save/post/check-in readbacks and under-18 states verified; both temporary accounts and all related data/media removed. Full suite 1107 passed across 119 files; typecheck/build clean. Earlier four test failures and automation retries named in removed QA captures; unpublished.
- [x] Phase 6 four-capture retake: 75o shows People/Workouts/Plans/Meals results; 75q shows populated Workouts above populated Meals; 76m has empty search with Recent then Your foods; 76p shows the USDA rice row first with Already in this meal. Visually checked at 390px/2x, no toasts. Both temporary members and all owned data removed; original USDA label/search restored. Full suite 1107 passed across 119 files with no failures/skips, typecheck clean. All removed QA captures retained; no app code changed or publication.
- [x] Health check-in follow-up: Home reuses the crew's pink Apple Health attachment and existing sheet; any attachment removes the header tag, and crew-page headers omit the crew for both members. Added three regression tests; full suite 1087 passed across 116 files on both runs with no failures, automatic checks clean. Retook ck-74b.png and ck-health.png and added ck-health-home.png at 390px/2x without toasts; temporary draft accounts restored then removed with all related data/media. Captures retained; unpublished.
- [x] Check-ins match posts (74a/74b): new-only 3:4 media and shared PostWorkoutCard/PostAttachmentSave, workout subline rules and retained plan/Health details. Real Home/crew readback, six-exercise sheet, Add/remove/Undo/reload verified; five 390px/2x captures retained in removed QA captures. Both temporary accounts restored then removed with subscriptions, crew, check-ins, sessions, sets, saved copies, seven exercises and six storage files; original accounts unchanged. Full suite 1084 passed across 116 files; automatic typecheck/build clean. One test failed once: workout-covers.database.test.ts / ships three credited, self-hosted photos for each of the eight focuses, because a temporary saved workout held a placeholder cover; passed after capture-fixture cleanup. Unpublished.
- [x] New-version posts and grids 3:4: fixed feed/post-page/carousel frames, grid skeletons and centered picked-photo previews; compared all eight uploaded references. Nine removed QA captures captures at 390×844/2×; real photo/video posting, crew frame, two-photo swipe, own/other grids and Save readback verified. Landscape video stays contained on black. Both draft accounts restored to classic and original flags/follows/content; two temporary posts and three storage objects removed. Full suite 1055 passed across 112 files on both runs with no test failures; typecheck passed; classic/check-in frames unchanged; unpublished.
- [x] Phase 5 Today card: all 16 new-version states with pure selection tests, crew counting/wording, plan/live/rest actions, loading/error retry and removal Undo toasts; 17 real-data captures at 390px in removed QA captures; Start/Resume, rest cancellation, both Undo paths and error retry browser-verified; 1006 tests and typecheck pass; temporary data removed; classic unchanged and unpublished
- [x] Home feed of visible posts under the Today card (new version): 390px captures p5-home-feed.png / p5-home-after-post.png

## Library videos, never cropped
- [x] Whole-video editor, uncropped native-shape feed/own post/strip, decoded trim thumbnails; photos, check-ins and classic unchanged.
- [x] Real 1080×1920 clip selected through mocked iOS PhotoLibrary bridge at 390px, posted and read back in crew Posts and own-post view; saved 4:5 crops ignored; all ten decoded frames load. Requested captures delivered outside removed QA captures. All 960 tests pass and typecheck clean; temporary member, crew, posts, day fixture, subscription checks and two storage files cleaned up; unpublished.
- Physical iPhone verification remains for José's next device check; browser native-shell mocks emit unrelated Firebase initialization errors, but the complete video flow succeeds.

## Phase 5.2 native picker hotfix
- [x] New-only runtime-checked Library/preview and photo/video camera fallbacks; local PactaraPhotoLibrary bridge loads permission-aware newest-first Recents and preselects one item. Native iOS shell mocks at 390×844 verified absent/present/denied/limited, photo/video, multiple picks, Next and Edit return. Requested captures delivered outside removed QA captures; full suite 953 passed and typecheck clean. Temporary member removed; unpublished. Swift/PhotoKit compilation and physical iPhone checks require the next native build on José's Mac.
- [x] Recents photo picking: build 1.5 and older open the Library picker on a Recents tap, skip the automatic first pick and use the phone camera input; build 1.6 reads picked files through the new `readFile` chunks. Shell mocks at 390x844 checked both builds. The Swift `readFile` is uncompiled until the 1.6 build on José's Mac.

## Phase 5.1c: Posted screen
- [x] Replaced the new-version You're in screen and following celebration modal with one Posted screen, preserving classic completion and share paths.
- [x] Recolored the launch wordmark for the Posted video and new-version share exports; classic share drawing remains unchanged.
- [x] Captured six 390×844 states from real draft check-ins; verified reduced motion, sound, manual play, Share, Close and Done. All 882 tests and typecheck pass; every temporary member, crew, post, subscription and media file was removed; unpublished.
- [x] Matched the Posted header to New check-in with pt-new-top and recaptured badge/no-badge at 390×844, preserving the originals. All 882 tests and typecheck pass; unpublished.
- [x] Made Posted media flex between 260px and 430px with a separate pinned-button row and scrollable content only when below the minimum. Captured the badge/description and no-badge states at 390×844 plus 375×667; the badge/description state has a 16px card-to-button gap and no overlap. All 882 tests and typecheck pass; unpublished.
- [x] Reused the Your progress medal through NewProgressMedal in the Posted badge banner at 40px, preserving BADGE_META titles and classic artwork. Captured the badge state at 390×844 and a true 3× banner crop; verified purple 1, white ring and no white backing circle. All 883 tests and typecheck pass; temporary capture data removed; unpublished.

## Toast clearance above pinned actions
- [x] Registered the new-version plan, plan-day, quiz, pact, notification and done-screen primary actions with useToastAbove; shared classic surfaces opt in only for the new version. Existing tab, Resume, classic builder and Share your win offsets remain.
- [x] Saved toast-planday-2.png and toast-plan.png at 390×844; both measured exactly 12px from toast bottom to button top. 836 tests and typecheck pass; temporary QA plan/account removed.

## Discover Pactara workout names
- [x] Applied the no-op-safe row update for 28 approved key-to-name mappings; this draft had no matching Pactara rows. Plan days and members' saved copies were untouched.
- [x] Replaced the plan-title overwrite in refresh_pactara_workouts with the approved mapping; verified all keys against the database, unique names and no A/B/C suffixes. 836 tests and typecheck pass.

## Icons, toasts, plan stat boxes
- [x] Use the v2 web and native iOS icons; there is no web manifest or Android icon set in this repo. Native icons require a new App Store build.
- [x] Route every toast reachable in the new version through newToast/newToastApi while preserving classic toasts and existing Undo support; success messages use the green check.
- [x] Reuse the new workout stat box on the new plan page; all three measured 56px at 390px with the requested type, spacing, fill and colors. Saved icons-1.png, toast-home.png, toast-planday.png and plan-stats.png. Classic plan checked without shared boxes; 832 tests and typecheck pass; temporary QA plan/account/subscription removed; unpublished.

- [x] Activity grouping review: diagonal 28px avatars aligned in a 40px slot, latest-post thumbnails retained, grouped check-in crew moved to time line, same-day join/pact grouping opens the crew; dl3-grouped.png refreshed at 390px; 678 tests and typecheck pass; temporary accounts/activity removed; classic notifications/server reads unchanged; unpublished.

- [x] New-version Activity grouping within Today/This week/Earlier: grouped reactions/comments/cheers/check-ins/follows, per-person multi-post groups, unread union, safe actions and grouped followers navigation; dl3-grouped.png added to removed QA captures; 677 tests and typecheck pass; temporary accounts/crew/activity removed; unpublished.

- [x] New-version Activity rows and matching pushes open their exact check-in, comment, profile, request or crew destination; deleted/blocked targets toast and stay on Activity; Back restores the same scroll position; two 390px QA captures in removed QA captures; 669 tests and typecheck pass; throwaway accounts and crews removed; unpublished.

## Phase 3 step 4
- [x] New-only followers/following pages, permission-gated profile stat taps, 30-row server pagination/search, follow/remove/unfollow actions; own and approved-other lists verified.
- [x] New-only Activity with existing crew/follow notifications, retained nudges/join requests/streak milestones/pact restarts/evening reminders, pending-follow row, shared read keys, matching bell/native badge window, poster-only media previews. Classic notification page unchanged.
- [x] Follow requests with confirm/delete/follow-back, private-account menu access, disappearance when already followed and empty state verified.
- [x] Six 390×844 base64 captures in removed QA captures; 655 tests across 67 files pass, build OK; all 39 QA accounts, crew and related rows removed; existing example data untouched; unpublished.
- [ ] Push-only reminder history cannot be displayed: 5 PM/personal reminders outside the recorded evening slot and ephemeral partner reminders have no saved event records. Push delivery unchanged; no fabricated history.

- [x] Tiny new-version follow-up: shared crew avatar ring defines its own white token, covering Crews/switcher/Find/header even outside profile token scope; progress link left offset removed. Browser checked actual shared component with 12 photo/fallback avatars at 28/30/36/40px and aligned name/bio/link; 19 existing profile/crew tests pass, build OK; no data changes, screenshots or publishing; classic unchanged.

- [x] Account deletion: both block endpoints cascade from auth.users like follows; reports untouched; two database regressions and actual Settings deletion for classic/new verify both blocks disappear, the complete report survives, audit is written and sign-out reaches /login; 638 tests pass, build OK; temporary accounts/reports/audits removed; no screenshots or publishing.

- [x] New-version avatars share the filled full-disc silhouette across profiles/editor, crew rows/stacks/switcher, chat, requests, pact screens and version-gated shared feed/safety avatars; 47/53/57 and Crews saved as base64 in removed QA captures; signed-in 20–96px avatars, editor, Block and chat checked at 390px; classic profile/chat retain their fallbacks; 636 tests pass, build OK; temporary accounts/crew removed, unpublished.

- [x] Phase 3 step 2: new-only own profile/menu/editor, crew week/plan/follow data, debounced username validation and real save/reload, working interim privacy/blocked/progress destinations; both account states and captures 47–52 verified at 390×844 in removed QA captures; second crew, plan link, photo picker, discard/Keep editing and classic profile/editor checked; 628 tests pass, compilation clean; both test accounts, crews, temporary plan and their rows removed, including plan history and subscriptions; classic unchanged, unpublished.
- [x] Phase 3 step 3 review: week card never shows a "0-day streak" chip (own and someone else's profile; a lone freezes chip goes full width), ••• menu rows share one 16px/2.25 icon (Report flag, Unfollow UserMinus, Remove follower UserX, Block last in red); captures 57 and 59 retaken into removed QA captures; 636 tests pass, compilation clean; demo accounts, follows, crews and check-ins removed; classic unchanged, unpublished.

- [x] Step 1 review: migration 0074 refuses classic follow targets, exposes can_follow and preserves follows on version switch; its private default is superseded by the owner's public-default decision. Regression coverage keeps existing privacy choices and teen protection intact; no UI or publishing.

- [x] Redesign profiles/follows step 1: migrations 0071–0073, locked follow/privacy RPCs, safe profile/list reads using existing streak rules, new-only notification source sharing read keys and opted-in push dispatch; 616 tests pass, two transient draft accounts followed/requested/accepted/blocked and removed with their data; no UI or publishing. Physical push delivery remains untested; next UI must call the server mutation wrappers for push dispatch.

- [x] Join requests design review: new-only white preview header/chips/member card/inline join states, request strips and edge-to-edge list, plain pending rows, single-line goal field/text Skip; six 390×844 captures in join-requests-2.json; asked/cancelled/full state, pending link, input/counter/Skip verified; QA Open Crew 2 and seven fillers removed; 578 tests pass, build OK; classic/business logic unchanged, unpublished.

- [x] End crew pre-ship review: deletion cascades/service cleanup verified, retained report/request blockers fixed without rewriting history; storage restriction removed; exact authenticated EXPLAIN with 8 members/2,000 examples removes 6 slow SELECT policies, keeps check_ins/daily_posts; classic video/photo-chat/comments/reactions/nudge/freeze checked; examples/accounts/media/functions removed; 578 tests pass, build OK, results/files/limits in removed QA captures; unpublished.

- [x] Redesign phase 2 step 5: discoverable crews, private owner/requester join requests with 14-day expiry and safe approval; Find/preview/requests/pending switcher/first-goal/settings UI; draft-only QA request/approve/decline and seven captures in removed QA captures; classic invites unchanged; push delivery and blocked-owner filtering verified in code only; 568 tests pass, unpublished.

- [x] Redesign top spacing: shared safe minimum for new-only headers and Settings subpages, preserve larger intro/done spacing and camera placement; four captures saved in top-spacing.json at 390×844 with first-row centers y=78; new Settings/subpages 56px vs classic 20px, simulated insets 0/47/59 verified; 564 tests pass, unpublished.

- [x] Redesign phase 2 step 4 visual follow-up: shared centered destructive alerts, round crew menu button, current crew first, about placeholder; captures 23, 25, 27, 28 verified at 390×844 and saved in phase2-step4b.json; Cancel checked, no destructive actions or new data; classic unchanged, unpublished.

- [x] Redesign phase 2 step 4: NewSheet crew switcher/menu, owner settings/about, locked owner-only transfer/removal and departure; existing invite/goal/pact/leave logic reused; captures 23–28; Save/reload/restore and rejected non-owner writes verified with existing QA accounts, no new rows or destructive actions; classic unchanged, unpublished. Notifications/mute/check-in unread controls omitted because they do not exist.
- [x] Redesign End crew: additive ended fields and owner-only action; ended crews excluded from active lists, access/writes, invite/join and scheduled jobs with history preserved; new-only confirmation/toast, QA End Test left ended, captures 29–30 saved, signed-in owner/non-owner guards verified, 568 tests passed; unpublished. Full query/file audit in removed QA captures

- [x] Redesign phase 2 step 3: new-version Home, camera/crew picker and done screen on existing check-in flow; QA screenshots 16–19 and combined base64 JSON; real five-second recording/upload/post and focused chat verified, temporary video/post/badge removed, optional QA Crew 2 retained; classic unchanged, 560 tests passed, unpublished

- [x] Profile Phase 3: approved Badges/Stats tabs, crew-scoped charts and insights, privacy; 390px/500px browser-only layout checks, typecheck and 544 tests passed; no database test rows or publishing
- [ ] Profile Phase 3 live data / crew switching / lifts navigation verification: existing-account sign-in unavailable; no test accounts or database rows created

- [x] Profile Phase 2: approved profile/Edit profile layouts, weekly freeze, nudge states, setup progress and Health in Settings; browser-only layout checks and focused/full tests passed (unpublished)
- [ ] Profile Phase 2 live save/freeze verification: needs an available signed-in account; no test accounts or database rows created

- [x] Profile safety: approved report/block menus, bilateral server enforcement, hidden posts, blocked people settings, admin review and focused tests (unpublished)

- [x] Free plan starts: plan-only paywalls removed, server restrictions audited, start/resume/switch/workout flows tested (unpublished)

- [x] Apple Health: iOS-only adapter, first-check-in prompt, Home workouts, posted stats, Profile settings, native instructions and tests (unpublished)
- [ ] Apple Health on device: enable HealthKit and usage description in Xcode, update privacy disclosures, and test permissions/sync in a native iPhone build on José's Mac (instructions ready)

- [x] Plans data: 6 moves without a demo swapped for library moves, goals strength/mobility, equipment type on every plan, Home No Equipment under Get moving again, 12 new plans, new Discover order (unpublished)
- [x] Discover for 18 plans: 8 goal tiles, All plans with filter chips and sheets (days, minutes, equipment, level, goal), cover cards, active plan first, crew days note (unpublished)
- [x] What's new sheet (November update): once on Home for accounts from before the release, saved on the profile, waits if another sheet or the paywall is up; What's new row in Account settings (unpublished)
- [x] Find your plan quiz: 4 questions, best match + 2 alternatives, Discover card and Workouts buttons (hidden with an active plan), browse with my answers (unpublished)

- [x] Plan sharing: Share panel on plan pages (send to a crew once, Share a link), plan card in crew chat (View plan, sender can delete, push + notification), public /p/<plan> page (signed in → plan page; signed out preview with sharer's first name, join/sign in keeps the plan and Home opens it), link previews with the plan cover; /p/ in the app-link file and launch links (unpublished)
- [ ] /p/ links open in the iPhone app — same Associated Domains native build as /w/ (steps in native-assets/ios/README.md)

- [x] Share your win: purple button/kicker, one streak number for badge + cards, no duplicate count; full-screen share screen (Story/Post, live video preview with card, Edit card switches remembered per card type, Instagram/Facebook Stories, Save video, More) rendering the MP4 on the phone (unpublished)
- [x] Share your win everywhere: own feed posts and Home Today card open the same screen with that post's own numbers; photo posts share as images; old picture card removed (unpublished)
- [ ] Instagram/Facebook Stories with movable sticker + direct Save to Photos — needs the PactaraShare plugin in Xcode, a native build and the Meta App ID (steps in native-assets/ios/README.md)

- [x] Workout sharing: save a crewmate's logged workout from the feed sheet; share a saved workout by link (/w/<code>, signed in/out/owner/bad link, auto-save after signup or sign in, link previews); /w/ links count as launch deep links; app-link file lists /w/* (unpublished)
- [ ] Shared-workout links open in the iPhone app — needs the Associated Domains capability in Xcode and a native build (steps in native-assets/ios/README.md)

- [x] One light launch screen (web + native config + iOS storyboard), no fixed timers (ready or 2.5s cap, 200ms fade), PactSplash removed, start-up checks in parallel, launch routes straight to login / notification or link / goal / pact / partner / Home; warm resume untouched (unpublished)
- [ ] Install the new iOS launch screen in Xcode and ship a native build — needs the Mac/Xcode project (files ready in native-assets/ios)

- [x] Workouts tab replaces Chat (dumbbell tab; chat button in Home header with unread badge), Workouts page (plan card + options, this week tiles, My workouts, Recent + sheet + do again, Your lifts), Lifts off Profile, leave/pick up/start over/switch plans, toasts above bottom bar (unpublished)

- [x] Builder follow-ups: "Discard changes?" sheet when leaving with unsaved edits, sets control wraps under the name instead of cutting the equipment label, picker line "reorder on the next screen" (unpublished)
- [x] Build-your-own: picker opens a New workout screen (name, drag order, sets) to save for later or Start now; My workouts rows open Edit workout (save changes, start, delete); only an explicit Start begins a workout; Workout done shows Update for saved workouts, Save as a workout for plan days/unsaved (unpublished)

- [x] Workouts follow-ups: Home "Log a workout" opens Start a workout; plan day bottom bar is only Start workout + caption; Workout done weekday and exercise history dates use the member's saved timezone (unpublished)

- [x] Exercise How to full page (markup): two-pose hero with pause and reduced motion, muscles, description, steps, tips/mistakes, too hard/too easy with swap into a live workout; only real-exercise fit cards tappable, tip cards static, no form-check button (unpublished)

- [x] Plan day as a full page (markup), tile pictures, full-screen how-to, change workout, start in logger; old preview sheet removed (unpublished)

- [x] Build-your-own workouts + weight tracking + exercise library: RepDB library (708, images in our storage), plan moves mapped, custom exercises, Start a workout, picker, set logger with prefill/tips/PRs/rest timer/minimize bar, Workout done, feed summary + sheet, exercise progress, profile Lifts, lb/kg + RepDB credit in settings (unpublished, awaiting review)

- [x] Mixed crews get one 8 PM push naming all (at-risk first); a personal reminder set 8:00–9:59 PM counts as the night's evening push; celebration judges teammates by their own today (unpublished, awaiting review)

- [x] One evening push (8 PM or 9 PM) per person per local day, recorded so repeat runs can't double-send; Groups list and crew page judge teammates by their own today (unpublished, awaiting review)

- [x] Crew page Today tab: members resting today show "Resting today", can't be nudged and aren't counted as due (unpublished, awaiting review)
- [x] Feed: rest/freeze days show without a post (today's own row, past combined row); GIF/photo-only comments read "{Name} sent a GIF/photo" in preview, push and notifications; solo/partner-search empty feed message restored (unpublished, awaiting review)
- [x] Feed follow-up: no day collapsing, older weeks load on scroll, one combined quiet row on past days, status-bar cover behind sticky day headers, "Weekday · Mon D" headers (unpublished, awaiting review)
- [x] Home redesign part 2: feed cards restyle (cards, action row, comments preview, quiet rows, day groups, comments sheet, loading/empty/offline, week-dots label)
- [x] Allow GIF/photo/video comments with no text

- [x] Home part 1 follow-ups: guide pill by account age, crew bar one line ("Rest days are automatic"), Today headline leaves out members resting today, pod → crew copy (unpublished, awaiting review)

- [x] Home redesign part 1: header pill only for new members (+ settings row), crew bar, single Today card, Crew today row with per-member week dots and nudges, skeletons (unpublished, awaiting review)

- [x] Paywall (no reviews, crews, yearly default), nudges once a day + covered check, missed cards show the day, morning reminder per group, 8 PM defers to 9 PM (unpublished, awaiting review)

- [x] Evening reminders per group (skip covered days / rest left), check-in rest screen per group, 9 PM freeze wording, Home pace bar hidden (unpublished, awaiting review)

- [x] Streak follow-ups: 9 PM at-risk push per group only when no rest days left; profile "weeks on goal"; Home This week + Mon–Sun dots; daily groups show target 5 (unpublished, awaiting review)

- [x] Streaks follow each group's weekly rule; rest days automatic (Mon–Sun local weeks); local-date streaks on profile, Groups and Home; feed shows "Rested · streak kept"; this week's missed days corrected

- [x] Remove the daily commitment (screen, Home card, reminders, missed-commitment tiles, onboarding copy); rest day moved to Home; Start workout removed from Home too — Home shows only Check in

- [x] Make the founder Overview summary follow the selected time range — six regression tests pass; private dashboard verified across all five ranges (7 days: 1 signup; today: 0)

- [x] Refresh cached photos on native app resume and prevent blank member tiles — resume regression test and browser photo recovery pass; physical-device verification remains blocked below
- [x] Reduce feed media requests and defer off-screen video downloads; build and existing regression tests pass
- [ ] Verify signed-in feed/video load times on device — blocked by unavailable signed-in preview session

- [x] Show the existing “How Pactara works” sheet instead of the welcome sheet on the first Home landing after signup, including partner signup
- [x] Waiting (search) screen: live radar animation, orbiting candidates, "We're looking for someone who's ready to show up with you." subline — no shimmer bar, no Continue button, no "Partner search active" badge
- [x] Waiting (search) screen headline: "Finding your accountability partner" (no "still"/"person" variants), wraps to two lines
- [x] Matched screen: dramatic reveal (pop-in avatars, glow burst, confetti)
- [x] Dramatic "matching you now" cinematic takeover immediately after tapping "Find me a partner", jumping straight to the matched reveal
- [x] Match reveal: paired portraits and equal goal treatment inspired by Tinder's composition, without dating cues
- [x] Match reveal: "It's a Match!" script headline that can't clip, equal-height goal cards
- [x] Waiting (search) screen: "Keep using Pactara" primary button (goes Home, search keeps running) above "Invite someone instead"
- [x] Use state-aware Pact names across Home, Check In, Groups, Chat, Notifications, and Profile
- [x] Fix the iPhone crash from the ••• menu on your own post: bottom sheet instead of dropdown, tap-to-top parking stands down during sheets/menus
- [x] Groups list and check-in celebration leave resting members out of the count and show them resting (moon), never nudgeable
- [x] Workout plans phase 1: Discover tab (Crews | Plans), six seeded plans, plan detail/day screens, free plan and workout starts, plan-day check-ins that advance the plan, feed plan tag, profile current/past plans
- [x] One entry point per plan action: "YOUR PLAN" badge in Discover list, Workouts card opens today's day (chevron, footer to plan), day-page kicker links to plan, "Today's workout" labels (unpublished)
- [x] Share a workout into crew chat: Share panel in Edit workout (send to crews / share a link), workout cards in chat with View workout, sender can delete, "shared a workout" notifications (unpublished)
- [x] Move crews out of Discover: Discover plans only, Home "Your crews" sheet + ••• crew sheet, Leave crew keeps history, crew wording, real crew rule labels (unpublished)

- [x] Workouts tab (no plan, no quiz answers): the "Not sure? Find your plan" card from Discover, shared component, with a centered "or browse all 18 plans" link under it (unpublished)
- [x] Redesign phase 2 step 1: new-version Crews tab and crew Today/Posts/Chat, QA Two and media-free check-in, screenshots 10–13 with base64 copies; classic unchanged, 554 tests pass (unpublished)

## Phase 2 step 6: End of pact (goals kept, option 1)
- [x] Pact done screen (member helper: "<Owner> runs <crew> and decides what's next.")
- [x] Next pact screen
- [x] New pact banner: bg #F5F0FF, radius 18, pad 14/16, margin 12px 16px 0; title 15/800 #4C1D95; body 14 #5B21B6 4px below; buttons 10px below, 8px gap, h36 r18 13/700 px12; primary #7C3AED/white, Later #EDE4FF/#7C3AED
- [x] Between pacts: same purple card; subline "Private crew · pact done"; owner/member copy per spec; Today card unchanged
- [x] Captures 38–43 into removed QA captures (42 owner gap, 43 member gap)
- [x] Crews tab: note removed, "N new" chat badge (new version; no crew limit)
- [x] Phase 2 step 7: Notifications off banner, Settings screen, Settings row Off (new version)

## Phase 4: Workouts and plans (new version only)
- [x] Step 1: Discover shell (Workouts placeholder + Plans tab, ?tab=workouts|plans, goal chips, YOUR PLAN card with crewmate line, quiz/match card); 390px captures in removed QA captures; classic /groups unchanged.
- [ ] Step 2: Plan page with start, menu, end, progress
- [ ] Step 3: Plan day
- [ ] Step 4: Quiz
- [ ] Step 5: Workout page (equipment, reps, tip fields)
- [ ] Step 6: Builder
- [ ] Step 7: Logger
- [ ] Step 8: Exercise page
- [ ] Step 9: Discover Workouts with Pactara + public workouts, saves and did-it counts

## Phase 4 step 6
- [x] Detailed muscle tags on all 707 tagged library exercises (Corpse Pose untagged); chips use them in the new version only.
- [x] Author full name when public or followed; first name otherwise; logged-out share pages unchanged.
- [x] Workout list names wrap; workout menu matches plan menu; Discover top spacing 13/12px.
- [x] New-version builder (new/edit), Build a workout in + Create, captures in removed QA captures; test data removed.
- [ ] Exercise picker still has its existing look (not restyled yet).

- [x] Logger rest bar: on warm gray under the white band, 48px, pinned; screenshot p4-7b
- [x] Workout cover library: 24 credited Unsplash photos in Pactara asset storage, three per focus with equipment variants; stable new-only cover keys from detailed primary muscles/equipment, Pactara plan covers and single-exercise drawings preserved; three 390px captures in removed QA captures; temporary QA accounts/workouts removed; unpublished.

## Phase 5 step 1a: New check-in page (new version only)
- [x] Review fixes: switch/header/secondary colors, camera note at top, discard confirmation for button/history back, unobscured scrolling; four removed QA captures captures at 390x844 with simulated 47/34px safe areas; temporary member/subscription/crews/check-ins removed, 863 tests passed and typecheck clean. Physical iOS swipe not device-tested.
- [x] Camera records only ("5-second check-in" label, record always enabled, already-in note)
- [x] New check-in page: clip, description, Tag it, workout card, crews, followers switch, pinned button, already-in note, draft keeps crews and followers
- [x] Followers choice saved per check-in (default off, off for under-18); nothing reads it yet
- [x] QA: six 390x844 screenshots in removed QA captures
- [ ] Step 1b: extra same-day check-ins rules

## Phase 5.1b: many check-ins a day, first counts
- [x] Server: counted per crew, skip push/badges for later check-ins; plan advances once per run/week/day on finish, with optional check-in attachment
- [x] Distinct-day profile totals; friendly Health reuse message
- [x] DB: is_counted_check_in + index; delete trigger re-points day post
- [x] Feed isCounted field (no UI); tests; DB QA

## Phase 5.1d crew feed (new version)
- [x] check_in_id on cheers/replies, per-check-in counts
- [x] One card per check-in, attached cards, 3 sheets, no weights
- [x] Notifications/Activity use the cheered check-in's photo and link (new version only)
- [x] QA: 10 screenshots p5-1d-, tests, typecheck, commit

## Phase 5.1d screenshot review fixes
- [x] Plain trailing menu, library drawing verification, exact comment thumbnails
- [x] Recapture top feed, unsaved/saved sheet, isolated plan/Health cards and Activity; remove temporary draft rows
- [x] Full tests including database tests, typecheck and commit; no publish

## Phase 5.2 camera-roll posts
- [x] Build posts flow (picker, edit, compose, share workout, posting strip, own post, crew feed)
- [x] Audience design superseded by the single-choice Compose update below
- [x] Tests + p5-2 QA screenshots (10 at 390x844); test data removed

## Phase 5.2 Compose design update
- [x] Attachment suggestion, workout cards and selection/edit sheets; meals remain hidden
- [x] Single-choice audiences, durable remembered defaults, privacy/teen rules, own-post audience editing and lock
- [x] Real draft-only posting, audience-edit readback, lock, picker/editor and defaults verified; nine 390x844 screenshots in removed QA captures; all temporary members, subscriptions, crews, posts, workouts, exercises and media removed; 939 tests pass, typecheck clean; committed without publishing

## Phase 5.2 visual review fixes
- [x] Compose and Share workout stone background, separate cards, icons, inline crew Change, lighter radios and exercise pills; updated length error copy only
- [x] Captured nine composer states plus single/multiple picker, video trim, Home posting strip, own Everyone menu, profile lock, mixed crew feed and Share workout at 390×844; 17 p5-2-fix- captures in removed QA captures
- [x] All 939 tests passed; preview compilation clean; actual posting/readback and zero page errors verified; both temporary members and every related row/media object removed; committed without publishing
- [x] Matched the Compose and Share workout canvas values, including headers, 92×116 media, cards, audience rows, icons, sheets, steppers, chips and dividers; recaptured and compared 22 p5-2-fix images at 390×844 with zero page errors. The specified 1.5px Add exercise border is inline, while Chromium reports it as 1px. All 939 tests and typecheck pass, build OK, temporary draft data removed; unpublished

## Phase 5.2 Round 3
- [x] Picker follow-up: picture icon before selection, numbered/empty rings in single mode, yellow lightning note; verified selected 1 plus five empty rings and multi stack, refreshed six p5-2-fix4 captures at 390×844 including Home with/without posting strip and three card-action states. 945 tests/typecheck pass, temporary draft accounts and related data/media removed; classic unchanged, unpublished.
- [x] Matched Share workout card/credit, auto-sized caption, posting border and single-star banner; captured eight p5-2-fix3 states at 390×844 with real library drawings, six picker items and first-open note. Verified values and successful post/media readback; temporary accounts, crews, workouts, library examples and media removed; 940 tests and typecheck pass; unpublished.

## Round 3 Home Today card
- [x] Matched Today card dimensions, type, icons, gradient and inline X; verified account-scoped dismissal after reload; captured Home with/without posting strip at 390×844, verified a real post goes live, removed all temporary draft data. All 940 tests/typecheck pass; classic Home unchanged; unpublished. Exact widths leave the plan title/subtitle wrapped at 390px, without clipping.

## Round 3 feed card actions
- [x] Tightened action buttons to 22px visible boxes with invisible 44px targets and a content-measured 16px group gap; preview has no minimum height. Recaptured the three p5-2-fix4 card-action images and measured exact row/preview padding and 10px icon-to-preview gap at 390×844; 945 tests/typecheck pass, temporary draft data removed, classic unchanged, unpublished.
- [x] All existing new-version feed layouts share icon/count actions with 44px targets, cheered flame, optional right-side cheer text and the earliest visible comment. Three 390×844 captures verified; comment icon/count/preview open threads and a comment saves/readbacks. Block-filtered library reads repaired with narrow migration; 945 tests/typecheck pass, temporary data removed; classic unchanged, unpublished.
- [x] Following feed application superseded by Phase 5 Home tabs below.

## Phase 5 Home tabs and full post sections
- [x] New-only Following/For you feeds, pagination, audience/block/hide enforcement, follow pills and empty states
- [x] Shared full workout/meal post sections and reversible library saves; own posts omit saves
- [x] Real 390px flow checks and six requested removed QA captures captures; all temporary example members, subscriptions, crews, content, workouts, meals, exercises and storage photos removed. Native shell points to the hosted app; 390x844 browser geometry passed without horizontal overflow or content under the bottom bar. Physical iPhone and actual safe-area inset emulation remain unverified.
- [x] Full suite: 989 tests across 107 files passed; automatic typecheck/build clean; saved without publishing.

## Complete your profile follow-up
- [x] Updated Find friends description and stable unfinished-first step order; added ordering regression test.
- [x] Retook 01, 03 and 20 at 390px without toasts using existing draft accounts; restored Nadia and Viktor to classic, left Rosa on her original new version.
- [x] Full suite: 1032 tests across 110 files passed on first run, no failures; typecheck passed; unpublished.

## Phase 5 Discover one page and search
- [x] Remaining new-only Discover thumbnails: match uses the shared flat dumbbell on the soft-purple token; fallback icons measured at 32px on covers, 24px on list thumbnails and 20px on search/active/match thumbnails. Refreshed 01/02/03/05/06/07/07b/08/15 at 390×844/2× without toasts; 07 shows genuinely empty Mobility and 07b keeps active Run. Original example fields and account version choices restored; temporary member removed. Full suite 1055 passed across 112 files, no failures; typecheck clean, unpublished.
- [x] New-only Discover corrections: shared flat icons, sentence case, active-plan goal filtering/progress, 12px chip spacing, inline errors, hidden zero saves/count on errors, persistent search ring and detailed skeletons. All 18 named captures retaken at 390×844/2× without toasts; 05 scrolled above the bottom bar and 07 shows active Dawn Run Base. Real plan/filter/retry/save/follow flows verified; original accounts and example fields restored, all four temporary accounts removed. Full suite 1055 passed across 112 files with no failures on any run; typecheck clean, unpublished.
- [x] New-only Discover top states, horizontal plans/workouts, all-plans and workouts lists
- [x] Authenticated search, privacy, follow actions, phone-only history and suggestions
- [x] 18 phone captures in removed QA captures at 390×844; real Follow/Unfollow/request cancellation, workout sheet/add/remove, plan start and retry/reset verified; Classic and legacy links checked; all temporary accounts/data removed and original version choices restored. Full suite 1054 passed across 112 files; automatic typecheck/build clean; unpublished. One focused test failed once: discover-page.test.ts / names the approved core kettlebell under-15 filters, then corrected and passed.
- [x] Compared uploaded Discover references; aligned card padding, match tags and kettlebell/under-15 empty state. Example numbers/content were not copied.

## Edit caption attachment fix (layout only)
- [x] Restore original workout/meal summary helpers, picker counts, wording and save behavior; remove count-equality and added meal mutation tests.
- [x] Keep only the edit-sheet workout full-width surface; composer workout and meal retain their approved white wrappers.
- [x] Refreshed all three captures at 390×844/2×; one-exercise edit retains "1 exercises · 1 sets". Painted edges x=16/374 (358px), exactly matching caption and edit Save. Full suite 1149 tests / 120 files passed; typecheck clean. Temporary member and all example rows removed; unpublished.

## Meal builder return fix
- [x] Return Cancel/Discard to the opening page, query and scroll for every meal-builder entry; leave Save destination unchanged.
- [x] Full suite 1155 passed (121 files), typecheck clean, 390px/2x Home captures saved. Home /home → /meals/new?forPost=false → /home, scroll 120px unchanged; Discover /discover/meals?q=&type=All returns unchanged; composer /post/compose uses forPost=true and preserves caption; Profile /profile?tab=meals returns with scroll 148px unchanged. Cancel and dirty Discard verified. This builder is a full-screen route with Cancel, not a swipe/X sheet. A successful Home Save was verified to open /profile?tab=meals as before, reported and left unchanged. Temporary test member, meal and foods removed; unpublished.

## Composer scope correction
- [x] Restore approved composer wrappers and meal typography, remove edit-sheet meal display; retained only shared card extraction, edit workout layout and meal-builder return fix versus 7b25913 (plus QA captures, tests and notes).
- [x] Recaptured composer workout/meal and edit workout at 390px/2x; deleted edit meal capture. Composer white wrappers x=16–374, cards x=32–358, 16px side inset + 10px top/bottom, meal title 15px. Edit card/caption/Save x=16–374. Full suite 1155 passed, typecheck/build clean; temporary member, posts, workout and meal removed.

## Home meal Save return
- [x] Successful Home Save restores origin URL and scroll, then shows the existing saved toast; other Save destinations unchanged.
- [x] Extended return tests: full suite 1157 passed, typecheck/build clean. Verified Home /home at 120px → Save → /home at 120px, Oat bowl saved toast; saved meal reads back in Profile. Captured removed QA captures at 390px/2x. Temporary member, meals and foods removed.

## Self-cheers
- [x] Owner posts/check-ins cheer and uncheer on Home, Crews and post detail; Profile's real post tile opens the same verified detail. Classic cards and crew quick-cheer use the same owner-allowed writes. Shared count/line includes the owner; legacy NULL and multi-crew scopes tested.
- [x] Push and Activity exclude self-reactions through a shared recipient rule; live Activity shows Primrose only. Existing badge/streak/freeze/profile progress calculations read check-ins, not reactions; regression checks confirm no reward/stat changes. No received-cheer reward/stat exists.
- [x] Full suite 1241 tests across 133 files passed; typecheck/build clean. Saved public/qa/hc-home-own-cheered.png at 390×844/2× (780×1688), visibly showing flame 2 and “Primrose and you cheered”. All temporary members, posts, crews, workouts, exercises, reactions, comments and subscription rows removed. Unpublished.
- [x] Meal plan quiz + shared goal + Plan preferences, hidden behind `meal_plans_enabled` (off). Captures `public/qa/mp-*` at 390×844 with ?mealplans=1 plus one flag-off capture; temporary accounts removed.
- [ ] Before the redesign becomes the default for new sign-ups, limit the "Pactara has a new look" screen (WhatsNewScreen) to members switching from classic, so brand-new members don't see it.

## Discover meal plans
- [x] Review fixes: comma-formatted calories, search diet line, five-tone sort-order gradient cycle; example-data file removed without changing the 15 draft rows. Recaptured and visually checked dr-02 through dr-07 at 390×844/2× with no browser errors; temporary member removed. Full tests passed, unpublished.
- [x] Flag-only meal section, completed-match/active cards, published nutrition summaries, teen-safe search and See all. Discover parent now renders its lists; the index retains the existing redirect and preview flag.
- [x] Eight 390×844/2× captures in public/qa/dr-01 through dr-08 reviewed. Real quiz save, one-match browse, retake, start/today view, adult search, teen row/search/list, Vegan filter and flag-off redirect verified. All 1554 tests passed; automatic typecheck/build clean. Temporary member and their answers/progress removed; 15 published example catalog rows stay only in this draft. Workout covers already missing in this draft use the unchanged fallback. No publish.

## Phase 7 screen 1: What's new
- [x] Replace only intro content/layout with the approved three emoji rows, Continue and Settings footer; preserve display rules, seen-date saving and Home destination.
- [x] WebKit iPhone 14 captures at 390×844/2× and 375×667/2× saved to public/qa/wn-01.png and wn-02-se.png; compared against the supplied HTML side by side. Simulated 59px/34px safe areas and shorter scroll layout checked; Continue saved the seen date, opened Home and stayed dismissed after reload. Temporary draft member deleted.
- [x] Full suite: 1563 tests across 143 files passed; typecheck and preview build clean. Not published.

## Phase 7 final screen: All set
- [x] Flow-only All set follows the last applicable step (not a persisted step); Go to Home replaces the URL. Reuse the signed own-profile query/avatar fallback and fresh saved privacy prefs, forcing teen display private; scrollable content and existing pinned Continue styling keep short screens clear.
- [x] WebKit captures in public/qa/as-01-photo-private.png, as-02-initials-public.png and as-03-se.png at 2×; real privacy save, photo/fallback, public state, long-name wrap, pinned Home, Home/reload and image-error fallback verified. Insets simulated at 59px/34px. All temporary members/profiles and uploaded photo removed. Existing new-version fallback is a silhouette, reused unchanged. WebKit reported a module-import warning, but all requested flows completed.
- [x] Full suite 1600 tests across 146 files passed; typecheck and preview build clean. No publishing.
- [x] Long-name follow-up: measure whole words in the loaded heading font, choose 32/28/24px, permit word breaks only at 24px. Recaptured as-03-se.png in WebKit with Alexandertheodorelongname: it still exceeds 319px at 24px, so the final fallback splits it; Maya/Alex/José each fit the full heading at 32px. Temporary member removed; full suite 1604 tests passed. Unpublished.

## Phase 7 screen 2: Pick your username
- [x] Review fixes verified in WebKit: title one line at 390 (36px) and 375 (34px), both 800/−0.8px/1.05; progress bars both x=58 to 366 at 390; keyboard input/status/Or try/chips visible above pinned Continue (bottom 496 with viewport 508), content scrollable. All five un-* captures refreshed/reviewed at 2×. Full suite 1571 passed; both temporary members and profiles removed. Unpublished.
- [x] Add persisted step selection, checked name-based prefill/suggestions, debounced input and unique-race handling; align intro progress and keyboard-safe Continue.
- [x] WebKit iPhone 14 at 390×844/2×: four requested public/qa/un-* captures reviewed; available/taken, keyboard viewport 508px (Continue bottom 496px), Back, persisted resume, save/readback and existing-username skip verified. Both temporary draft members and their profiles removed. Full suite 1571 tests across 144 files passed; typecheck and preview build clean. Unpublished.

## Shared-link photo and desktop fixes
- [x] Profile OG uses the public profile avatar signer with original-format transforms, logs fetch/format/timeout/signing failures without URL tokens and can recover original storage bytes. Production storage-path shape verified with a draft upload and profile.
- [x] All four shared-link pages and unavailable states center content/header/pinned actions at 480px on desktop; 390px stays full width. Four requested captures saved in public/qa. Temporary member, uploads and flag removed; example-data file unchanged.
- [x] Tests passed; production failure could not be reproduced locally, so exact production fallback cause remains unconfirmed until logged by the new diagnostics. Not published.

## Meal plan week list
- [x] Replace overview meals with week/day rows and batched eaten counts; hide eating controls before start. Pure row text and eating-visibility rules live in meal-plans/week-view.ts to keep browsing read-only and avoid per-row requests.
- [x] Full suite: 1697 tests across 158 files passed; preview build clean. Four requested 390×844/2× screenshots reviewed in public/qa; real start, two eaten ticks read back on Sunday, future week navigation and unstarted recipe browsing verified. Temporary member, profile, meal progress, eaten ticks and subscription rows removed. No migrations or example-data file changes; unpublished.
- [x] Follow-up: week rows use updated_at converted to the member's local start date (only Start writes it; no non-internal triggers), separate from the Monday anchor. Expanded label is ALL WEEKS and the current group is marked This week. Full suite 1700 tests passed; both requested screenshots recaptured/reviewed with Monday–Saturday nutrition and Sunday 2 of 5 eaten. Temporary member and all progress removed; no migration or db/seed.sql changes; unpublished.

## Discover Workouts See all muscle search fix
- [x] Share search name candidates and muscle/angle ranking, plus the same card loader with exercise focus; preserve default ranking and explicit sorts, URL muscle selection and manual overrides. No design or database changes.
- [x] 120 focused tests passed, including concrete count/order parity for abs, biceps, glutes, lats and a workout name, pagination, sorts and chip overrides; full suite 1866 passed / 179 skipped with database-writing tests disabled. Preview build OK. No database data added or changed.
- [ ] Live signed-in Search → See all verification: blocked because this draft has no auth accounts; account/data creation was avoided for this no-database-change fix.
- [x] Faster Search/Activity taps from Home: Activity loader prefetches without blocking, Activity loading placeholders, header Links with intent preload, idle preload of both routes; unpublished.

## Join a crew signup and owner findability prompt
- [x] Replace only the new signup method step with up to three active open crews, ranked by last-seven-day check-ins, existing join requests, and existing start/solo destinations. Invite signup still skips it.
- [x] Add a per-crew one-time owner prompt using an atomic claim; dismissal counts as seen and visibility changes only on explicit consent through the existing settings save.
- [x] Verified 390px open/empty signup, Requested and Continue, start/skip destinations and owner prompt dismissal with browser-only fixtures. All card lines fit; no browser errors. Full non-writing suite: 2110 passed / 195 skipped; 40 focused tests passed, including four read-only database checks. Preview build and typecheck clean. No accounts, content, discoverable values, example-data files or public/qa folder changed.
- [ ] Live signed-in request and owner enable readback: requires existing draft accounts/crews; this draft currently has neither and this request forbids example data.

## Public crews: no personal goal
- [x] Replace public-crew joining so it stores an empty goal, creates no synthetic approval, and never opens a goal sheet or goal route; invite and signup paths included.
- [x] Hide goal and pact controls on public crews, use the public menu subtitle, and omit the profile goal and setup step while leaving private crews unchanged.
- [x] Typecheck and preview build clean; 45 focused tests passed, including real join/empty-goal/no-request/pending-goal checks. Signed-in 390px join and menu verified; temporary member and crew removed. Full suite: 2365 passed, with 14 unrelated existing word-filter failures reproduced alone. No data backfill or example-data changes.

## Carnival crew covers, one-time founder action
- [x] Bundle the 17 original JPEGs; add Apply carnival covers in Admin → Groups using the Reports founder gate, exact public/active/Pactara-owner matching and null-only writes with unused-upload cleanup. Rio and existing covers stay unchanged.
- [x] Add pure matching/skip tests. No migrations, example-data changes, generated type changes or public/qa files. Live application is intentionally left to the founder after publishing.
- [x] 13 matching/skip tests passed; full non-writing suite 2197 passed / 190 skipped. Preview typecheck/build clean. At 390px the founder button is visible, the no-key view is locked, and no browser errors occurred. All 17 JPEGs match their uploaded originals byte for byte. Upload action deliberately not run; no data or storage changes made.

## Find a crew: public stack
- [x] Reuse the existing full-width public card in a vertical stack with its 12px gap and side margins; keep order, private section and Your crews unchanged.
- [x] Put PUBLIC_STACK_LIMIT = 30 in discoverySections, cap only the Find stack, and show See all only above 30; preserve both full-list routes.
- [x] Share singular/plural member wording across public cards and private rows, including both full-list pages. All 22 crew-page tests passed, including 18/30/31 public crews and 1/2/0 member counts; preview build clean. No database, example-data or generated type changes.

## Plan your workouts and meals: screens (pass 2)
- [x] Pass 1 fixes: thin split days top up from neighboring parts (never above level or outside equipment), and the calf raise and abs stay pinned last wherever moves are shown or started. Generated database types left as the platform wrote them.
- [x] PlanSetupFlow from handoff to the weekly plan, in signup after Photo for everyone and at /plan-setup; one signup progress bar with the arrow-space fix; resume per account; dark crew step; funnel events with the step key only; a split counts as the workout row on Get started.
- [x] Preview-only /plan-setup-demo (?teen=1, ?invited=1, ?safe=0, ?fail=1), refused on the live hosts and in the phone app.
- [x] Six paths tapped through at 375x640 and 393x754 (plus 360x640 and 430x932) with every screenshot reviewed; the real page and the signup wiring checked signed in against this draft's own data.
- [x] Home feed card that opens /plan-setup: built in pass 3 as the entry tile.

## Plan your workouts and meals: Home Today area (pass 3)
- [x] Stage A: screen fixes (full-bleed handoff photo, split ring and week line, meal arc positions, spread plates, 360x640 fit).
- [x] Stage B: 512 recipe photos, one per catalog recipe, every one checked against its name; shown on the recipe page and in the day view; a test that each recipe has its file.
- [x] Stage C: workout and meal tiles and the slim crew line on Home; split progress (migration 0193, a missed workout carries over); a split rest day counts as a crew rest day in crews, nudges and reminders; /my-week; preview-only /today-demo.
- [ ] Not checked on a real phone: status bar icons and safe areas on the tiles and My week.

## Your week page (pass 4)
- [x] Step 1: tile lines only wrap at the dot, full-width tile buttons span the tile, training weekdays shared only inside running crews (0193 edited in place, repeated in 0194 for this draft), split history table (0194), missed and moved rules, rest-day training, keeping your place.
- [x] Step 2: /my-week is the light Your week page (one open day, real past weeks, projected future weeks, ready-made plan on its real week), "Today / See my week" on Home, rest-day tile shows the next workout.
- [x] Step 3: Change plan sheet (each row opens only its own screens with Save), Stop workouts and Stop meals with their questions.
- [x] Step 4: preview-only /week-demo with 16 states; checked at 320x640, 360x640, 393x852 and 430x932.
- [ ] Not checked: exercise drawings on the week page (this draft's exercise library has no pictures), meals on the real page with a started meal plan, a real phone's status bar and safe areas.

## Free plan quiz on the web (/quiz)
- [x] Part 1: public quiz, week picked on the server, result page, Android email list, analytics, privacy lines, tests. noindex, not linked, unpublished.
- [ ] Part 2 (owner's next message, same draft): create the account, App Store screen, the plan waiting in the app. "Save my plan" goes to /signup until then.
- [ ] Not checked: a real phone, and the TikTok and Instagram in-app browsers.

# Computer welcome page
- [x] Shared third layout and static QR; old computer page and local pictures removed. Old CDN streak image retained so previous versions still work.
- [x] 36 focused tests pass; three computer sizes, short-window scroll, enlarged text, focus, reduced motion, tab pause and phone download regression checked. Twelve computer photos total 304,308 bytes.

# Reel workouts: names, sharing and accuracy
- [x] Names right after saving, Start with every exercise, time doses as timed sets.
- [x] Shared, crew and post copies keep every exercise, with rest and time.
- [x] Reading instructions, rest, real length, result version 7. Tested on the owner's reel: doses and rest right, moves 2 and 3 still misread by the current AI model.
- [ ] Owner's decision: a stronger AI model for reading workouts.
- [ ] Circuits (exercises back to back for a number of rounds): waiting for the owner's screens.

# Share links for single meals and imports
- [x] `/meal/<code>` and `/i/<reel>`, share buttons, saving after signup or login, previews, "servings" wording for packaged foods.
- [ ] Not checked: a real iPhone (share menu, links opening the app) and real previews in Messages, WhatsApp and Instagram.
