# Workout Match

Members pick what they train today and how long they have, then swipe through up to 12 complete workouts built for them. Swipe right to match: start it now or save it to My workouts. New-version app only.

## Flow

```text
Home: Workout Match card ─▶ /match
  first time ─▶ Setup 1 Equipment ─▶ 2 Level ─▶ 3 Goal (saved on the member)
  every time ─▶ A Focus (up to 2) ─▶ B Time ─▶ Loading (~2.5s) ─▶ Deck
  Deck ─ ♥ ─▶ Match screen (Start now / Save / Keep swiping)
       ─ end ─▶ End of deck, or the "not enough matches" card
  Saved workout ─▶ exercise page ─▶ Swap in ─▶ workout, row highlighted, toast with Undo
```

- The ⚙︎ button on Focus and on the deck reopens Setup with the saved answers filled in.
- Today's deck (cards, position, matches, skips) is kept per local day. Coming back the same day resumes at the same card with no loading screen. Undo never shows the loading screen either.
- The Home card sits right under the Today card, new version only. Its mini cards show grids from a sample build using the member's setup, or a default Full body build before setup.

## Focus to parts map (keys from muscle-parts.ts)

| Focus | Parts |
|---|---|
| Push | chest_upper, chest_middle, delts_front, delts_side, triceps_long, triceps_lateral |
| Pull | back_lats, back_upper, traps_upper, delts_rear, biceps_long, biceps_short |
| Legs | quads_rectus, quads_lateralis, hamstrings_hinge, hamstrings_curl, glutes_max, calves_gastroc |
| Back & Bis | back_lats, back_upper, traps_upper, traps_lower, biceps_long, biceps_short, biceps_brachialis |
| Chest & Tris | chest_upper, chest_middle, chest_lower, triceps_long, triceps_lateral |
| Glutes | glutes_max, glutes_medius |
| Arms | biceps_long, biceps_short, biceps_brachialis, triceps_long, triceps_lateral |
| Shoulders | delts_front, delts_side, delts_rear |
| Full body | chest_middle, back_lats, quads_rectus, hamstrings_hinge, glutes_max, delts_side, core_rectus (lighter dose) |
| Core | core_rectus, core_obliques, core_transverse |

Two picks are merged into one set with no duplicates, and "<focus>" text reads "Glutes & Core".

## Setup mapping

- Equipment: Full gym = barbell, cable, machine (plus dumbbells, kettlebells and bands). Dumbbells = dumbbell. Kettlebells = kettlebell. Resistance bands = band. Bodyweight is always allowed. The first build step lists the real equipment values in the exercise library and completes this map.
- Level: Beginner allows beginner only. Intermediate allows beginner and intermediate. Advanced allows all.
- Goal doses:
  - Build muscle: 3×10, 90s rest
  - Get stronger: 4×5 on compound moves and 3×8 on isolation moves, 150s rest
  - Burn fat: 3×15 as a circuit, 30s rest
  - Stay active: 2×12, 60s rest
- Time to exercise count: 20 min = 4, 30 = 5, 45 = 7, 60+ = 8 or 9. The roughly 5 min warm-up comes on top.

## Builder algorithm (pure, src/lib/workout-match.ts)

1. Candidates: exercises with non-empty parts, not cardio or stretching, with allowed equipment and level, that touch at least one target part.
2. Greedy cover: while parts are uncovered and slots remain, take the move that covers the most uncovered parts. Break ties by compound move first, then least recently seen in history, then a seeded random pick. Short sessions therefore favour two-part moves.
3. Fill the remaining slots with extra volume for the target parts, at most 2 moves per part.
4. If any part is still uncovered, set coverage to "main". Otherwise set it to "every", which decides the card's green line.
5. Order: compound first, then by number of parts, isolation last.
6. Warm-up: 2 easy bodyweight or band moves for the target area, 1×10 each.
7. Doses come from the goal.
8. Variety: build up to 12 workouts with different seeds. Reject any workout that shares more than half its exercises with one already accepted. The signature is the sorted exercise ids.
9. History: signatures seen in the last 14 days move to the back. A workout done before shows "You did this last <weekday>".
10. Pactara ready-made workouts may join the deck only if they pass the same checks.
11. Returns up to 12 workouts, plus a reason when there are fewer (for example, few moves for this equipment), for the "not enough matches" card.
12. A coverage helper also produces the soft time note.

Naming: the focus plus a word from the goal or the lead move, for example "Back & Bis Builder", "Pull & Curl", "Legs Squat Strength" or "Core Burner". Names never repeat within one deck.

Unit tests cover: target-only parts, no cardio or stretching, the equipment and level filters, every vs main coverage, exercise count by time, compound moves first, doses by goal, overlap of half or less, history rotation, fewer than 12 with a reason, two-pick merge, the time-note wording, and grid tile spans (3, 1 spare, 2 spare, 10 or more with +N).

## Data model (one schema-only migration, no rows)

- `profiles.match_setup jsonb` holds `{ equipment[], level, goal, minutes, completed_at }`. Minutes is the remembered time choice.
- New `match_history` table: id, user_id, day, focus text[], signature, workout_id (nullable), action (match / skip / start / save), created_at. Owner-only access.
- The day's deck stays on the device per member and day. History powers rotation and the "last Tuesday" line across devices.

## Swap after matching

- On NewExercisePage, when opened from a member's saved workout: "Swap it for" lists only moves that share a part with the current move and fit the member's equipment. It sits under the green line "✓ Also works your <part>", and each card has a purple "Swap in" button.
- Swap in replaces the move in that saved workout and keeps its sets. It then returns to NewWorkoutPage, highlights the row for about 1.5s, and shows the toast "Swapped in <name>" with Undo.
- The NewWorkoutPage hint becomes "Tap an exercise to see how to do it or swap it".

## Analytics (PostHog, through workout-analytics.ts)

match_setup_completed, match_focus_picked, match_time_picked, match_deck_shown, match_swipe (direction, signature, position), match_undo, match_start_now, match_saved, match_deck_end, match_not_enough_shown, match_equipment_added, match_swap_in.

## Technical details: files

- New in src/lib: workout-match.ts, workout-match-grid.ts, match-deck-state.ts and match.functions.ts (save setup, record and read history), plus tests for the pure files.
- New route: src/routes/_authenticated/match.tsx, with the current step kept in search params.
- New in src/components/redesign/match/: MatchEntryCard, MatchSetup, MatchFocus, MatchTime, MatchLoading, MatchDeck, MatchCard, MatchGrid, MatchScreen, MatchDeckEnd, NotEnoughCard.
- Changed: home.tsx, NewExercisePage.tsx, NewWorkoutPage.tsx, workout-analytics.ts.
- Reused: NewSheet pieces, ExerciseDemo images, saveBuiltWorkout, useStartWorkout().startSaved, new-toast and the client exercise library.

## Open questions

1. Is the focus-to-parts map right? Should Legs include calves, and should Full body include core?
2. Does "Full gym" also include dumbbells, kettlebells and bands? I assumed yes.
3. For Get stronger, is the split dose (4×5 on compound moves, 3×8 on isolation moves) right?
4. Should "See skipped workouts again" reload only the skipped cards? I assumed yes.
5. Should Start now go straight into the workout, even when the member has an active plan? I assumed yes, using the existing start flow unchanged.
