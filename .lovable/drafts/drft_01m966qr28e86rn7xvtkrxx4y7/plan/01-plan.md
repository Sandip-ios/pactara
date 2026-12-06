# Daily recommended workout on Home + once-a-day push

## What members get
- Home (Following tab): a "YOUR WORKOUT TODAY" card right after the Today card. It replaces "Find today's workout" and shows today's pick with an animated cover, the same workout block feed posts use, Start and Save buttons, body-part chips for swapping, and a footer that leads to the Match quiz or to more matches.
- One push a day, at the member's reminder time or about 7 AM local. Tapping it opens Home at the card.
- A new "Daily workout" switch in notification settings, on by default.
- Members on a plan get no new card. Their push names today's plan day.

## Which workout (same answer for card and push)
The pick is fixed for each member and local date:
1. Active plan: today's plan day (push only).
2. A body part they swapped to today: that body part.
3. Workout Match setup: the body part they trained least recently in the last 7 days, built by `buildMatches` with their equipment, level and time.
4. No setup: bodyweight, beginner, 30 min, by local weekday. Mon Lower (Glutes & Core), Tue Push, Wed Core, Thu Pull, Fri Full body, and the cycle repeats on Sat and Sun.
Ties, and the choice among the up to 12 matches, use a seed made from the member id and local date, so a refresh shows the same workout.

## Conflicts with AGENTS.md and current code
1. Two pushes at once: the daily check-in reminder already pushes at `daily_reminder_time`. Using that same time for the workout push sends two pushes together. I recommend sending the workout push at 7 AM local for everyone, or else 1 hour before the reminder time.
2. Evening slot: a reminder set between 8:00 and 9:59 PM belongs to the shared evening slot (`claim_evening_push`). The workout push never claims that slot. If the reminder falls in that window, the workout push goes out at 7 AM instead.
3. Lower (Glutes & Core) is not a single Match focus. It gets built from the glutes and core focuses together (Match accepts a list of focuses), and the header reads "Glutes & Core".
4. No dead ends: "See more matches" needs the swipe deck to open on a given body part. I'll add a focus parameter if it doesn't have one yet. Save goes through the existing `saveBuiltWorkout`, which never starts a workout ("building never starts" rule).
5. Rest days and local dates come from streak-rules. No separate date loops.

## Technical details
- `src/lib/daily-workout.ts` (pure): `pickDailyFocus`, `dailyWorkoutSeed(userId, date)`, `dailyWorkoutPushCopy`, `shouldSendDailyWorkoutPush`. Tests cover the plan, setup and no-setup cases, least-recent body part with ties, the weekday rotation, a stable result for the same day, the swap override, the push copy (no equipment vs gear, plan wording) and each skip case.
- `src/lib/daily-workout.functions.ts`: authenticated `getDailyWorkout` and `setDailyWorkoutFocus`.
- `DailyWorkoutCard.tsx` plus a crossfade cover hook (IntersectionObserver, reduced motion), reusing `FeedWorkout` and `useStartWorkout`. NewHome renders it in place of `MatchEntryCard`. The Match intro sheet and the Settings entry stay.
- Deep link `/home?today=workout` through `launch-links.ts`. Home scrolls to the card, then clears the query.
- One schema-only migration, no content rows:
  - `daily_workout_choices (user_id, local_date, focus)`, readable and writable only by its owner.
  - `daily_workout_push_sends (user_id, local_date)` with `claim_daily_workout_push`, service role only.
  - `notification_preferences.daily_workout_enabled boolean default true`.
- Hourly hook `api/public/hooks/daily-workout.ts`, with the same apikey check as the other hooks. It skips members who already checked in or logged a workout today, are on a rest day, have push off or have this setting off. It claims the day row, then sends through the existing FCM sender. Scheduling it on the live app is a separate step after accept.
- AGENTS.md line: the daily pick is pure in daily-workout.ts per member and local date, card and push share it, and the push uses its own per-day claim and never the evening slot.
- No example data, no public/qa folder, nothing published.
