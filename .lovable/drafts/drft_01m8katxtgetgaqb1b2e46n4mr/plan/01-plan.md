# Phase 7: public profile pages and link previews

## Routing approach

Today `/u/$userId` sits under the signed-in layout, which runs only in the browser (no server rendering) and sends signed-out visitors to /login, so crawlers never see its head tags. One route file can't serve both, so:

- New top-level route `src/routes/u.$handle.tsx`, server rendered: loader calls a public server function, `head()` builds title, description, og:image and noindex from the result. This stays the shared URL.
- The in-app profile moves to `src/routes/_authenticated/m.$userId.tsx` (and `m.$userId_.follows.tsx`): same components, same `?tab=` search, no visual or behaviour change.
- `/u/$handle` `beforeLoad` in the browser: if a session exists, `redirect` (replace) to `/m/$userId` with the same param and search. In the app and on in-app taps this happens before render. A signed-in person opening the link in a web browser gets the server page first; its body waits for the session check, so no flash (crawlers only read the head).
- Every in-app Link/navigate to `/u/...` changes to `/m/...`; `/u/<id>/follows` redirects to `/m/<id>/follows`. Share buttons keep sharing `/u/<username or id>`; notification links to `/u/` keep working through the redirect.

```text
/u/josetogbe --SSR--> public page + og tags (crawler / signed out)
      `-- browser, session found --> /m/josetogbe (existing in-app profile)
```

## Server function: `getPublicProfile({ handle })`

`src/lib/public-profile.functions.ts` (no auth), work in `public-profile.server.ts` with the service client. Resolve `lower(username) = lower(handle)` first, then `id = handle` when it is a uuid. Returns only:

```ts
type PublicProfile =
  | { state: 'unavailable' }
  | { state: 'private'; id; name; firstName; username; avatarUrl }
  | { state: 'public'; id; name; firstName; username; avatarUrl; bio: string | null;
      plan: { name; coverUrl; week; weeks } | null;
      posts: { id; imageUrl }[] }  // newest first, max 12
```

- `unavailable`: unknown handle, deleted account, birthday within 18 years (same check as migration 0071), classic members (below). Decided before any other field is read, so nothing reaches page, head or OG.
- Private = `is_private`. `plan` and `posts` reuse the in-app profile's visibility rules, evaluated for a viewer who follows nobody. Images signed through `media-urls.ts`. No email, birthday or counts.

## Classic members with no username (your call)

Every profile defaults to private, and classic members never saw the privacy choice or set a username. Option A, safest, what I'll build: any `app_version <> 'new'` member gets state c on page, meta and OG. Option B: show them as private (state b) without the @username line.

## Page `/u/$handle`

Frame copied from the signed-out view in `w.$code.tsx`; states web-1, web-2, web-3 match the mockups with copy word for word. Grid tiles are not links; hidden at 0 posts; bottom padding clears the bar.

Head: public = "<Name> (@username) on Pactara", bio or "Follow <First> on Pactara.", og:url + canonical `https://pactara.lovable.app/u/<handle>`, og:image `/api/public/og/profile/<handle>`, summary_large_image. Private: same plus noindex. Unavailable: title "Pactara", no og:image, noindex.

## OG images (same renderer and Cache-Control as the invite OG route)

- `src/routes/api/public/og/profile/$handle.ts`: same resolver; purple card with avatar (85% white ring, or initial letter), name, @username, wordmark. Unavailable → plain Pactara card. Ellipsis for long names, never under the avatar or wordmark.
- `src/routes/api/public/og/workout/$code.ts`: public fields via `getSharedWorkout`; WORKOUT label, name, first 3 exercises via `targetLine`, first exercise image right ~35%, wordmark. `w.$code.tsx` head gets og:image, twitter:image, summary_large_image.

## Pending follow

`src/lib/pending-follow.ts` (like `pending-shared-workout.ts`), stores the handle with an expiry. Header Sign in → store + `/login`; Join → store + `/signup`.

Applied by one hook, `useApplyPendingFollow`, mounted once in `_authenticated/route.tsx` after the first-open flow is done. That single point covers classic signup, the new signup flow and login without editing any of them or the crew/plan steps:
1. take and clear the intent (cleared first, so at most once);
2. `resolvePendingFollow({ handle })` (signed-in) returns the target id only if available, not self, and not blocked either way;
3. call the existing `followUser({ target })`; the database already turns it into a request for private profiles;
4. errors are logged and ignored.

## Tests

Pure decisions in `src/lib/public-profile.ts`, tests in `src/test/`: username (case-insensitive) then id, under-18 → unavailable for page data, head tags and OG card, classic → unavailable, private carries no bio/plan/posts, pending follow applied once after signup and after login, skipped for self, under-18 and blocked.

## QA screenshots

web-public.png, web-private.png, web-missing.png (390x844 @2x), og-profile.png, og-workout.png (1200x630).

## Conflicts

- `public/qa/` was removed on purpose before the last merge, and files there are publicly served. I'll save the screenshots to your Files instead unless you say otherwise.
- This draft has no real data, so "José's real profile" isn't here. I'll add example data to this draft (a public member with your name and username josetogbe and a stand-in photo, a private member, an under-18 member, a shared workout).
- The in-app profile URL moves from /u to /m. Screens are unchanged; old links go through the redirect.
