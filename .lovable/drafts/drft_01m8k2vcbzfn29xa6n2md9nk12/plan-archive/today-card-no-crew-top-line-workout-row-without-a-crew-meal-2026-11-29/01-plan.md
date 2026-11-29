# Today card: no-crew top line, workout row without a crew, meal plan row

Applies to everyone on the new version (Following tab). Classic Home untouched.

## 1. No crew
The Today card always shows. Top line: "Start or join a crew" (15px/800) / "Friends notice when you show up" (13px #6B6660), pill "Find a crew" (36px, #EDE4FF, #7C3AED, 13px/700) going where "Start" goes today. Below it, a 1px #F0EDE9 divider, then the plan rows. Card: margin 12px 12px 0, radius 20, white, padding 14. With no plans, it's just the top line (no divider).

## 2. Workout row without a crew
The same row as with a crew (cover, name, "Week X, day Y · Title · N min", Start / Resume / Done). Today the no-crew card returns early and never shows it.

## 3. Meal plan row (with or without a crew, only when meal plans are on)
Under the workout row, or right under the top line / crew part. Cover 44px or a fork-knife tile (#EDE4FF). Name 15px/700. "Today · N of M meals" 12px #57534E, pill "Open" to the meal plan's today view. When all are logged: "Today · All meals logged" + green Done chip (same as workout Done).

## 4. Collapse
The card collapses to one slim line only when everything for today is done:
- With a crew: checked in + plan workout done (as today) + all meals logged if a meal plan is active.
- No crew: workout done (if a plan is active) + all meals logged (if active).
The no-crew slim line keeps "Find a crew" (the crew line is always there). Wording: "All done for today" with the green check.

## 5. Get started copy
Done workout and meal rows: "Started · It's on your Today card". All-done: "Your plans are always on your Today card."

## Where the data comes from
- Active meal plan: `member_meal_plans` (one per member: plan_slug, started_on). Name and cover come from `meal_plans`. Today's meals come from the plan content (`src/lib/meal-plans/catalog.json` via getMealPlanContent).
- Today's day: `planToday(started_on, localToday())` from `meal-plans/plan-view.ts`, the same math the meal plan page uses.
- N: `meal_plan_eaten` rows for that plan slug with eaten_on = the member's local today, counted by slot.
- M: see the conflict below. Recommended: the number of meals in today's plan day (`dayEntries`). That's exactly what the meal plan's today view counts ("N of M eaten"), so the two never disagree.
- One new authenticated server call, `getTodayMeal({ today })`, returns { slug, name, coverUrl, eaten, total } or null. It's cached under its own key, and marking a meal eaten on the meal plan page also refreshes this key.

## Conflicts with how the app works today
- Meals per day: the meal plan page doesn't use the member's meal rhythm. Every catalog plan has 5 items a day (3 meals + 2 snacks) whatever rhythm they picked, and the today view says "N of 5 eaten". Using the rhythm (e.g. 2 meals) would show "1 of 2" on Home and "1 of 5" on the plan. I'll use the plan day's count unless you want the rhythm, which would also need the meal plan page changed.
- Rest day / freeze: these come from a crew, so they only exist with a crew. With a crew on a rest or freeze day, the workout row stays hidden as today, but the meal row still shows (you still eat). Without a crew there's no rest day; the workout row always shows the plan's next day.
- Check-in without a crew: you can't post a check-in without a crew, so a finished plan workout stays in the Done state for the day (it never moves to "checked in", which hides the row today).
- Workout live: Resume behaves as today, and the meal row sits under it unchanged. The collapse never happens while a workout is live.
- Multi-crew: the crew part and expand list are unchanged. The meal row joins the plan rows below it.
- Loading / error: the crews loading/error card is unchanged. If only the meal call fails or is loading, the meal row is left out (no skeleton, no error), and the card doesn't collapse until meals are known.
- Plan finished (today is past the meal plan's last week): no meal row.
- Example meal plan: the one I added last time ("Lean & Simple") has no plan content, so its page wouldn't work. I'll replace it in this draft's example data with the real catalog plan "Classic Lean" (no cover, so the fork-knife tile shows).

## Files
- `src/lib/home-today.ts`: add meal input/state and the new collapse rule (pure).
- `src/lib/__tests__/home-today.test.ts`: tests for the no-crew workout row, meal row states, and collapse with/without crew.
- `src/lib/today-meal.ts` (pure: today's N/M from entries + eaten rows) + test.
- `src/lib/today-meal.server.ts` / `today-meal.functions.ts`: the getTodayMeal call.
- `src/components/redesign/NewTodayCard.tsx`: no-crew top line, rows under it, meal row, slim line.
- `src/components/redesign/NewHome.tsx`: load meal status (only when meal plans are on), pass it in.
- `src/components/redesign/NewMealPlan.tsx`: refresh the Home meal key after marking eaten.
- `src/lib/get-started.ts` + test: the copy changes.
- Example data for this draft: swap in Classic Lean.

## QA (iPhone WebKit, 390x844, 2x, temporary accounts deleted after, flag off)
- tc-01 no crew + workout plan
- tc-02 no crew + meal plan (2 of 5 logged)
- tc-03 no crew + both
- tc-04 crew + both
- tc-05 meals all logged (Done chip; plus the collapsed line when the workout is also done)
- tc-06 no crew, no plans (top line only)
Also checked: Open lands on today's meal view, Find a crew goes to the same place as before, meals off hides the row, and the full test suite and build pass.
