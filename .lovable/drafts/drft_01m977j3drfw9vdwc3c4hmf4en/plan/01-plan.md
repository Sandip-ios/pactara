# Fix duplicate multi-crew check-in on retry

## Findings (from the code)

1. Why it partly saved but showed an error
- The composer uploads the video, then waits at most 20 seconds for the save. If that runs out or the connection drops, it shows "Couldn't post your check-in, your connection looks weak".
- The server saves one crew at a time and never uses a transaction. Each crew gets its check-in and daily post, then a streak check, badge award and crew push, all one after another. That makes 8 to 12 calls per crew.
- With 5 crews, a dropped connection or the 20 second limit in the middle leaves the finished crews saved while the phone reports failure. Your 4 rows at 20:32:32 to 37 (about 1.5 s per crew) fit this: the request was cut off before the 5th crew.
- The crew order comes from the server's membership list, not the phone, so Fit Fam came last and was the one left out.

2. Why the retry uploaded again and added duplicates
- Post runs the whole flow again from the start. It uploads the media under a new random name and sends a new request. With no attempt id, the server cannot tell a retry from a real second check-in.
- When a crew already has today's check-in, the server marks the new one "not counted" but still saves it. That is on purpose for real second check-ins, and it is how Primrose and Camila got duplicates.
- How the retry picked its crews: the selection comes back from the saved composer session and keeps only crews still listed. The default selection leaves out crews that already show "in today". The code alone can't show why Busi and FitFam dropped out while Primrose and Camila stayed. The likely cause is a crew list that refreshed with only some crews marked done, or the member changing the chips. Step 1 checks this.

3. Fit Fam's ended pact
- The crew filter only looks at whether `ended_at` is empty, not at the pact's end date. So Fit Fam was accepted as active. Nothing rejected it and it did not cause the failure; it was just last. It is a separate bug: a crew past its end date still shows as active on Home.

4. What a duplicate same-day check-in affects
- Streaks and badges: nothing. Streaks count distinct dates, and the second check-in is not counted, so it earns no badges and sends no crew push.
- Daily post: no change, it still points at the first check-in.
- Feed: it shows as a second post that day.
- Counts: anything that counts check-in rows instead of days goes up by one, for example the profile check-ins tile and the founder totals. Step 1 confirms which screens.
- Push: only Fit Fam's retry save sent a push. The two duplicates sent none.

## Fix

1. Confirm first, read only: pull the 7 Dec 6 rows and the server logs around 20:32 to confirm a cut-off request rather than an error. List exact row ids, and check which counts read raw rows.
2. One attempt id per check-in: created when the member taps Post and stored in the composer session with the uploaded media path. A retry reuses both, so the media is uploaded once.
3. One atomic save for all crews: a database function takes the attempt id and crews and saves every check-in and daily post in one transaction. A unique key on (member, crew, attempt) makes a repeat call return the rows already saved. Crews saved earlier are skipped and only missing ones are added.
4. Slow work comes after the save: badges, pushes, plan progress and workout linking run only for crews newly saved in that call. A retry then never pushes twice or moves a plan forward twice.
5. Client: on a timeout, ask the server whether the attempt was saved. If it was saved in full, go to the celebration instead of showing the error. Give multi-crew posts a longer timeout.
6. Ended pacts: count a crew past its end date as ended in the crew filter and on Home. This is a separate small change.
7. Tests:
   - A retry with the same attempt adds nothing.
   - A partly saved attempt adds only the missing crews.
   - A real second check-in (new attempt) still posts as not counted.
   - A retry sends no second push.

## Cleanup (not done, data left as is)
A cleanup would remove the retry's duplicates and keep the first attempt's rows:
- Primrose + José: the 20:34:05 to 06 check-in with `...-checkin-1796610843779-fzs6l8.mp4`
- Camila + José: the 20:34:05 to 06 check-in with the same video
- Keep Fit Fam's 20:34 row, its only one. Optionally point it at the first video and delete the second upload and its poster.

## Technical details
- `src/lib/daily-posts.functions.ts`: recordCheckIn loop, getMyTargetGroupsAndTz end-date filter.
- `src/routes/_authenticated/check-in.notes.tsx`: submit, upload reuse, timeout and status check.
- `src/lib/redesign-checkin.ts`: session gains `attemptId` and `mediaPath`.
- Migration: `check_ins.attempt_id uuid`, partial unique index (user_id, group_id, attempt_id), security definer RPC `post_check_in_attempt` modeled on `post_health_check_in`; Health check-ins move onto the same path.
- Plan logging still commits separately (known gotcha); run it only for newly saved rows.
