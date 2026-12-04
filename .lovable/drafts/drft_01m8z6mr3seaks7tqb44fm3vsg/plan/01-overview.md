# Faster Search and Activity taps from Home

## What delays each tap

| # | Cause | Tap | Likely wait on iPhone | Fix |
|---|---|---|---|---|
| 1 | Activity's loader waits for the whole Activity list (5 server calls in parallel, the slowest one decides) before the screen changes, whenever the cache is empty or older than 30s | Activity | 300 ms to 1.5 s, depending on signal | Don't wait in the loader: start the fetch without awaiting it (prefetch) |
| 2 | Activity reads its list with a "suspend until ready" query and has no loading state, so even without the loader wait it would show a blank screen until data comes | Activity | Same as 1 | Needs a loading state (see below) |
| 3 | Header buttons navigate on tap instead of being links, so the app-wide "preload on touch" never runs. Screen code downloads only after the tap | Both | 50 to 300 ms first time per launch, near 0 after | Make both buttons router links (same look) so code and data start loading on finger-down; also warm both screens' code once Home is idle |
| 4 | Every screen first re-checks the signed-in session (local, no network in normal cases) | Both | Under 20 ms | Leave as is |
| 5 | Activity's loader first reads app version settings; already cached by Home, so no network | Activity | Under 5 ms | Keep, it's cheap |
| 6 | Discover renders nothing while app version settings are loading | Search | 0 from Home (already cached) | Leave as is |
| 7 | Discover itself: no loader. It starts 6 queries (plans, my plan, saved quiz, plan starts, workouts, crews) but each section already has a skeleton, and the matching math is small | Search | First paint not blocked | None needed |

So Search's delay is almost entirely cause 3 (code download on tap). Activity's delay is mostly causes 1 and 2, plus 3.

## Loading states today

- Search (Discover): has an existing loading state (skeleton blocks for the top card and each row). With fixes it appears right away.
- Activity: has **no loading state**. Once the loader stops waiting, a first visit with empty cache shows a blank screen until the list arrives. Options, your pick:
  - A. Approve a simple loading state for Activity (e.g. a few grey placeholder rows in the existing list style). This is new UI.
  - B. No new UI: keep a short wait only when nothing is cached (first open per launch), and show instantly with cached data otherwise. Combined with preloading on finger-down, the first open will usually still feel slightly slow.

## Technical details

- `activity.tsx` loader: replace `await ensureQueryData(activityOptions)` with `void prefetchQuery(activityOptions)` when data exists (option B: await only if `getQueryData` is undefined). Option A: add `pendingComponent` or a Suspense fallback around `NewActivity`'s `useSuspenseQuery`.
- `NewHome.tsx` lines 144-145: wrap the icon buttons as `<Link to="/groups">` / `<Link to="/activity">` (Button `asChild`), keeping classes, so `defaultPreload: "intent"` (delay 0) loads chunk + loader on touchstart.
- After Home's first render, `router.preloadRoute({ to: '/groups' })` and `/activity` in idle time to have the code ready.
- Verify: throttle network in preview at 390px, time tap to first frame for both, empty and warm cache.
