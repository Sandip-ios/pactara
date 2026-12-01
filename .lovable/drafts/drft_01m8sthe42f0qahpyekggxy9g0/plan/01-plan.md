# Discover search by muscle parts

Plan only. Build starts when José sends images 00 to 13 and says "Build it"; layouts, spacing and colors will match the images exactly.

## What I found in the code
- Each exercise has one `focus` key from `src/lib/muscle-angles.ts` (9 groups, 28 old parts such as back_width, glutes_thrust, legs_quads). Traps is its own group; Quads, Hamstrings, Calves and Inner thighs sit under "Legs"; there is no Forearms or Adductors group.
- Search logic is in `src/lib/exercise-search.ts` (query understanding, vocabulary, angle card, Round out, coverage pill), workout ranking in `src/lib/search-workouts.ts` and `src/lib/discover-workouts.ts`, screens in `DiscoverSearch.tsx`, `DiscoverExercises.tsx` and `NewExercisePage.tsx`.
- Discover's search placeholder today is 'Try "no equipment" or "glutes"'.
- This draft's own data has no exercises loaded, so the retag is checked against the catalog migrations, not live rows. The count of exercises left with no parts comes from that list.

## Build order
1. Parts list: the new 12 muscles and 36 parts with labels, hints, the three notes, and one "why" line per part for the details sheet. Traps parts move under Back.
2. Migration: add `exercises.parts`, retag every catalog exercise by id with all parts it clearly trains, keep `focus` untouched and marked unused. Nothing in example data.
3. Search rules (pure, tested): new vocabulary; one-muscle query gives tabs per part; broad queries give tabs per muscle; per-part lists with "+ other part" tags; coverage line.
4. Search box and empty state: new placeholder, Recent with Clear all, Search by muscle chips, Popular exercises chips.
5. Results: tab row with ✓ on covered parts; All tab (intro line, part headings with hints and notes, 3 exercises + See all N, Workouts top 3 + See all, then people, plans, meals); part tabs (description + all exercises, no workouts). Coverage pill and dots removed in search.
6. Exercise rows and selection: shared row with numbered circle like Add exercises, two tap areas (44px circle), one selection across tabs, cleared on new text or Cancel; bottom tray with count, Clear, coverage line, chips with ✕, "Add N to a workout".
7. Details sheet (NewSheet): demo, name, equipment · level, TRAINS tags, why line, first 3 steps + Show all, Select / "✓ Selected · tap to remove". Old "Which part" grid and Round out removed; the exercise page shows the same Trains tags.
8. Adding: "Add N exercises to…" sheet; Save as a new workout (prefilled "{Muscle} workout", newItemDose, saveBuiltWorkout, opens the workout with "Saved to your workouts", never starts it); or append to a saved workout, skipping duplicates, with the two toast wordings.
9. Workout ranking and the Workouts See all page use parts, with identical counts.
10. Tests for parsing, tagging, multi-part selection and coverage, add flow duplicate skip; typecheck, full suite, 390px browser check against the images.

## Questions for José
1. Broad queries: "legs" = Quads, Hamstrings, Glutes, Calves, Adductors; "arms" = Biceps, Triceps, Forearms; "upper body" = Chest, Back, Shoulders, Biceps, Triceps. Right?
2. Workout row muscles lines get rebuilt from the new exercise parts, so saved workouts need no data change. OK?
3. Cardio, mobility and full-body moves that train no listed part stay untagged and show only in name searches. OK?

## Technical details
- Additive migration: `parts text[] NOT NULL DEFAULT '{}'`, per-id updates, `COMMENT ON COLUMN focus IS 'DEPRECATED: replaced by parts'`. It reaches the app only when the draft is accepted.
- `muscle-angles.ts` becomes the parts module; `exercise-search.ts` drops `roundOut`, `coveragePill` and single-focus reads.
- New pure `src/lib/search-selection.ts`: toggle, numbering, coverage, append-with-skip.
- AGENTS.md: exercises carry many parts in `exercises.parts`; `focus` is deprecated.
