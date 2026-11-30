# Native build 1.5: badge, Can't connect screen, iPhone widgets

Your architecture is sound. Two corrections and the answers to your open questions are below. Nothing is built until you OK this.

## Answers to the open questions

**What the server can't compute today**
- **Workout running:** the server can't see it. The running workout lives only on the phone, in the app's local storage.
- **Plan paused:** no such state exists. Workout plans are only active, completed or stopped. My proposal: show PLAN PAUSED only for a stopped run that was not replaced by a new plan, worded "Resume plan". If you'd rather drop the state, I'll leave it out.
- **Membership lapsed:** computable from the subscriptions row. A store purchase that hasn't reached the webhook yet can briefly look lapsed. On lapse the widget shows MEMBERSHIP, never wrong data.
- **"Exercise 2 of 3 · Romanian Deadlift" and the timer:** only the phone knows these (same reason as above).
- Everything else can be computed on the server: check-ins, streaks (via streak-rules), rest days, the plan's next day, meal progress and next meal, crew in/out, reminder time (`daily_reminder_time`, falling back to 6 PM when reminders are off), and the member's time zone.

**How "workout running" is known:** the app writes a small snapshot to the App Group through the bridge (started at, workout name, exercise index and count, current exercise name). It writes on start and on every exercise change, and clears it on finish or discard. The widget layers this over the server state: if a snapshot exists and is under 6 hours old, it shows IN PROGRESS with a live `Text(timerInterval:)` timer. Nothing is posted to the server, which keeps workout data on the phone and fits the existing Health rule.

**Partner crews:** a partner pairing comes back as a crew of two named after the partner ("Jade"). Nudge and in/out work the same way. The crew picker lists it as "With Jade".

**Deep links** (universal links on https://pactara.lovable.app, routed through the existing appUrlOpen/launch-links path):
- Start (plan workout): `/plans/<slug>/day?week=&day=` with `autostart=1`. This is the existing "Start workout" path, so plan tagging stays correct.
- Resume: `/workout/log`
- Check in / Check in now: `/check-in?group=<id>`
- Pick next plan / Get a plan / Take the quiz: `/find-plan`
- Resume plan: `/plans/<slug>`
- Start a new pact: `/home?crews=1`
- Keep going (membership): `/home`, where the existing app paywall takes over
- See check-ins: `/home?group=<id>`
- Sign in: `/login`
- Tapping the widget body opens `/home?group=<id>`

## What gets built

1. **Badge:** add `@capawesome/capacitor-badge` to the plugin list, raising the count from 12 to 13. Update the plugin test and the README count. The server badge push stays as a backup.
2. **Can't connect screen:** Capacitor `server.errorPath` points to a local page in the native shell with the purple-P wordmark, "Can't connect", "Check your connection and try again" and a Try again button. The page retries once automatically after 3 seconds, and Try again reloads https://pactara.lovable.app. The web boot watchdog stays.
3. **Widget sign-in:** a new revocable widget token table with owner-only access. The app gets a token after sign-in and stores it in the App Group keychain. Sign-out and account deletion revoke and clear it. Only a hash is stored. The server marks when each token was last used, at most every 10 minutes.
4. **Widget data:** `GET /api/public/widget/today` plus `POST .../meal-eaten` and `POST .../nudge`. These live under the public path because the widget has no app session. Every call checks the Bearer token in the handler and answers 401 when it's invalid. Meal ticks reuse the setEaten rules, and nudges reuse the same nudge rules and daily limits as the app. All state decisions sit in one pure, tested module that follows your priority list.
5. **Widget extension** (iOS 17 for the widget only; the app stays iOS 15): small, medium, lock screen circular and lock screen rectangular, built in SwiftUI to the approved boards. Edit Widget gets a crew picker. The timeline refreshes about every 30 minutes, with extra entries at the reminder time and at midnight. When offline it shows the last data with "Updated <time>". Ate it and Nudge work as App Intents without opening the app.
6. **Bridge plugin** `native-plugins/pactara-widget`: set and clear the token, write the running-workout snapshot, reload all widgets, and report whether this build has the widget. On web and older builds it does nothing.
7. **Widget refresh:** the app tells the widget to refresh after a check-in, a meal tick, starting or ending a plan, crew changes, sign-in or sign-out, and when the app goes to the background.
8. **In-app prompt:** "Keep your streak on your home screen" opens once after a check-in. It shows only in the new version and only in builds that have the widget, styled like NewSheet, with Show me how / Not now. Seen-state is per account, like What's new.
9. **Version:** 1.5 build 6.
10. **Designs:** save `native-assets/ios/PactaraWidget/design/widgets.html` and the `.py`, then render the 8 boards with Playwright to compare against while building.
11. **README:** a new section in the existing numbered style. It covers adding the widget extension target, the App Group and keychain group on both targets, iOS 17 for the widget, the badge plugin, the 13-plugin sync check, the version bump, testing on a real iPhone, and what to check when something fails.

## QA
- Unit tests for the state priority, the token check, and the meal and nudge rules on the endpoints.
- Temporary test members and crews in this draft only, to check each state the endpoint returns. Deleted afterwards. No example data, nothing published.
- I can't compile or run the Swift code here. You'll need to check that on the iPhone.

## Technical details
- Migration: `widget_tokens(id, user_id → auth.users on delete cascade, token_hash text unique, created_at, last_used_at, revoked_at)`. Grants go to authenticated and service_role, with owner-only select/update RLS. Inserts happen only through server functions using the service client.
- Pure module: `src/lib/widget-state.ts`. Server: `widget.server.ts` and `widget.functions.ts` (issue/revoke). Routes: `src/routes/api/public/widget.*`.
- Swift: `native-assets/ios/PactaraWidget/` with Provider, Entry, Views per family, Intents and a shared Keychain/App Group helper. SF Pro at the board sizes and weights.
