# Meal plan sharing

Mirror workout plan sharing (`/p/$slug`, pending-shared-plan, shareLink) for meal plans.

## 1. Share button (in app)
- `NewMealPlan.tsx` Overview hero only: add `<Circle label="Share">` with lucide `Share` (20px) in the existing top row, opposite Back (the row is already `justify-between`).
- Tapping calls `shareLink(`${SHARE_ORIGIN}/mp/<slug>?from=<my id>`, "<Plan name> · a Pactara meal plan")` with the same success and fallback handling as the workout plan share.

## 2. Public page `/mp/$slug`
- New top-level route `src/routes/mp.$slug.tsx`, server rendered; its loader calls `getPublicMealPlan({ slug, from })`.
- `src/lib/meal-plans/public-meal-plan.functions.ts` + `.server.ts`: reads the catalog server-side, checks `meal_plans_enabled` in `app_flags`, and returns only a public DTO: slug, name, summary, weeks, goals, primary_diet, avgKcal, avgProtein (via `dailyAverages`), usesNetCarbs + avgNetCarbs, week 1 Monday meals `{ label, kind, time }`, snack labels, sharerFirstName. Never recipes, ingredients, steps, swaps or groceries. Pure shaping in `public-meal-plan.ts` so it is testable; catalog.json is never imported client-side.
- `sharerFirstName`: service-client lookup of `from` (uuid only), returned only when that profile is 18+ and `app_version = 'new'`, else null.
- Flag off or unknown slug: unavailable state.
- Signed in: replace-redirect to `/meal-plans/$slug`, like `/p` (see Conflicts). Unavailable + signed in: "Go to Home".
- Signed out, reusing the Overview's colors, `Chip`, `NewStatBox` and meal row look (exported for reuse):
  - Hero gradient #DCFCE7→#FEF3C7 160deg, diet emoji 72px right at ~60px top; wordmark (P #7C3AED, rest ink) and "Sign in" (#6D28D9) inside the hero; optional "<First> shared a meal plan with you" (15px/600 #44403C); name 30px/800; "<weeks> weeks · 3 meals and 2 snacks a day".
  - White section: MEAL PLAN label, goal + diet chips, summary, stat boxes (cal, protein, net carbs if used), "Daily average across the plan".
  - "WEEK 1 · MONDAY" card: Tile + name + "Breakfast · 10 min", no chevrons or checks, not tappable; collapsed "2 snacks" row with names.
  - Fixed bottom like `/p`: "Join free to start this plan", helper "After you sign up, the plan is waiting for you."
  - Unavailable: lucide Utensils in a lilac circle, "This meal plan isn't available", "It may have been taken down. Pactara has other free plans to try.", "Join free", helper "Free workout and meal plans on Pactara."
  - While the session check runs: background + header only, as on `/u`.
- Join and Sign in both run `setPendingSharedMealPlan(slug)`, then go to `/signup` or `/login`.
- `src/lib/pending-shared-meal-plan.ts` (same shape as pending-shared-plan) and `useOpenSharedMealPlan`, mounted next to `useOpenSharedPlan` on Home: opens `/meal-plans/<slug>` once and never starts it.
- Head: title "<Name> · a Pactara meal plan", description = summary, absolute og:image + twitter:image `/api/public/og/meal-plan/<slug>`, `summary_large_image`, og:url + canonical `https://pactara.lovable.app/mp/<slug>`. Unavailable: noindex, no image.

## 3. Link preview `/api/public/og/meal-plan/$slug`
- Same pureimage renderer; new `mealPlanCard` in `og-cards.server.ts`.
- Gradient #DCFCE7→#FEF3C7 160deg drawn as strips. At x 64: "MEAL PLAN" 40px/800 #7C3AED letter-spaced; name #1C1917 800 from ~100px, max 2 lines, shrinking before it truncates, wrap width ending left of the emoji; "<weeks> weeks · <kcal> cal a day" 50px/600 #44403C. Wordmark bottom-left (P #7C3AED, rest #1C1917).
- Emoji ~330px tall, right 64px, vertically centered, drawn from bundled PNGs for 🥗 🥙 🐟 🥕 🌱 🥩 🥑 (Noto Emoji, Apache 2.0, with a license note), loaded server-side.
- Unknown slug or flag off: the plain Pactara card. Same cache headers as the other preview routes.

## 4. App links
- `apple-app-site-association` lists `/p/*`, so add `/mp/*` to `paths` and `components` the same way. The in-app link handler is generic, so `/mp/` links open in the app.

## QA
- Tests: the public DTO never contains recipes, ingredients, steps, swaps or groceries; flag off gives unavailable; under-18 or classic sharer gives no sharer line; the pending meal plan opens once and never starts the plan.
- Screenshots in `public/qa/`: mp-in-app-share.png, mp-web.png (classic-lean, signed out, with sharer), mp-missing.png at 390x844 @2x; og-meal-plan.png and og-meal-plan-long.png (longest plan name) via curl.
- The meal plan flag is switched on in this draft's data only, for the screenshots.

## Conflicts
- The signed-in redirect lands on `/meal-plans/$slug`, which a member with meal plans off (classic, or flag off for them) can't open. Proposal: redirect there only when meal plans are on for that member, otherwise Home.
- Teens are kept out of meal plans in the app. A signed-out page can't know the visitor's age, so it shows to anyone signed out; after signup, a teen gets whatever the in-app page shows teens today, unchanged.
- Sign in stores the pending meal plan, as asked. Profile links deliberately don't do this for follows, but opening a plan has no side effect, so it's safe.
- On classic Home, a pending meal plan is dropped without navigating, since classic members can't open meal plans.
