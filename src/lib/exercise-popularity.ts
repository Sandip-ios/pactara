/**
 * Editorial popularity tiers for the bundled RepDB library, keyed by exercise ID.
 * This intentionally lives in code: no catalog data or member data is changed.
 * Every ID not listed here is "common".
 */
export type ExercisePopularity = "staple" | "common" | "niche";

const STAPLE_EXERCISE_IDS = [
  // Back
  "assisted-pull-ups", "barbell-row", "bent-over-db-row", "bent-over-ez-bar-row",
  "cable-bent-over-row", "chest-supported-db-row", "chest-supported-machine-row", "chin-ups",
  "close-grip-lat-pulldown", "close-grip-pull-ups", "deadlift", "dumbbell-deadlift",
  "ez-bar-reverse-grip-row", "face-pull", "hex-bar-deadlift", "inverted-row", "kettlebell-deadlift",
  "lat-pulldown", "neutral-grip-pull-ups", "pendlay-row", "pull-up", "rack-pull",
  "reverse-grip-bent-over-row", "reverse-grip-lat-pulldown", "seated-cable-row", "single-arm-db-row",
  "smith-machine-bent-over-row", "smith-machine-reverse-grip-bent-over-row", "sumo-deadlift", "t-bar-row",
  "v-bar-lat-pulldown", "wide-grip-pull-ups", "wide-grip-seated-cable-row",
  // Biceps
  "barbell-curl", "barbell-preacher-curl", "bicep-curl", "cable-curl", "cable-hammer-curl",
  "concentration-curl", "db-preacher-curl", "db-reverse-curl", "ez-bar-curl", "ez-bar-reverse-curl",
  "hammer-curl", "incline-db-curl", "machine-bicep-curl", "machine-preacher-curl", "preacher-curl",
  "reverse-curl", "seated-dumbbell-curl",
  // Chest
  "bench-press", "cable-fly", "chest-press-machine", "db-bench-press", "db-fly",
  "decline-bench-press", "decline-bench-press-barbell", "decline-db-fly", "dips", "dumbbell-floor-press",
  "incline-bench-press", "incline-db-press", "incline-dumbbell-fly", "incline-push-ups", "knee-push-ups",
  "machine-chest-fly", "pec-deck", "push-up", "smith-machine-bench-press", "smith-machine-decline-bench-press",
  "smith-machine-incline-bench-press", "wide-grip-bench-press",
  // Legs and glutes
  "barbell-calf-raise", "barbell-lunge", "barbell-reverse-lunge", "bodyweight-calf-raise",
  "bodyweight-reverse-lunge", "bodyweight-squat", "box-squat", "bulgarian-split-squat", "db-goblet-squat",
  "db-lunge", "db-squat", "db-sumo-squat", "dumbbell-calf-raise", "dumbbell-front-squat",
  "dumbbell-romanian-deadlift", "dumbbell-split-squat", "front-squat", "glute-bridge", "goblet-squat",
  "hack-squat", "hip-thrust", "horizontal-leg-press", "leg-curl", "leg-extension", "leg-press", "lunge",
  "machine-calf-raise", "romanian-deadlift", "seated-calf-raise", "seated-leg-curl", "smith-machine-squat",
  "split-squat", "squat", "standing-calf-raise", "step-ups", "sumo-squat", "walking-lunge",
  "dumbbell-hip-thrust", "hip-abduction", "smith-machine-hip-thrust",
  // Shoulders
  "arnold-press", "cable-lateral-raise", "cable-reverse-fly", "db-shrug", "dumbbell-reverse-fly",
  "dumbbell-shoulder-press", "dumbbell-upright-row", "lateral-raise", "machine-reverse-fly",
  "machine-shoulder-press", "ohp", "pike-push-ups", "plate-loaded-shrug", "push-press",
  "seated-db-press", "seated-dumbbell-lateral-raise", "shrug", "smith-machine-shoulder-press",
  "smith-machine-shrug", "upright-row",
  // Triceps
  "bench-dips", "close-grip-bench-press", "close-grip-db-bench-press", "db-skull-crusher",
  "dumbbell-tricep-extension", "overhead-tricep-extension", "seated-dip-machine", "skull-crusher",
  "tricep-kickback", "tricep-pushdown", "v-bar-tricep-pushdown",
  // Core
  "ab-wheel-rollout", "bicycle-crunch", "cable-crunch", "captains-chair-knee-raise", "crunches",
  "dead-bug", "hanging-knee-raise", "hanging-leg-raise", "high-plank", "lying-leg-raise", "plank",
  "reverse-crunches", "russian-twist", "side-plank", "sit-ups",
] as const;

export const NICHE_EXERCISE_IDS = [
  // Back, including mobility and advanced gymnastics
  "archer-pull-ups", "back-lever", "behind-the-neck-lat-pulldown", "behind-the-neck-pull-ups",
  "bench-pull", "commando-pull-up", "deficit-deadlift", "dumbbell-bench-pull", "flexed-arm-hang",
  "front-lever", "human-flag", "jefferson-curl", "muscle-ups", "pause-deadlift", "pause-pull-up",
  "pilates-leg-pull-back", "reverse-plank", "reverse-tabletop-hold", "ring-muscle-up", "rope-climb",
  "scapular-pull-ups", "sled-row", "thoracic-bridge",
  // Biceps
  "cheat-curl", "drag-curl", "ez-bar-spider-curl", "kettlebell-curl-iso-hold", "spider-curl",
  "trx-bicep-curl", "zottman-curl",
  // Chest
  "archer-push-ups", "balance-dome-push-up", "one-arm-kettlebell-floor-glute-bridge-press", "planche",
  "planche-lean-floor", "pseudo-planche-push-ups", "ring-support-hold", "spiderman-push-up", "spoto-press",
  "stability-ball-push-up", "stability-ball-push-up-hands-on-ball", "straight-bar-dips", "svend-press",
  "db-svend-press", "kettlebell-svend-press", "single-db-svend-press", "triceps-dip-hold-bars",
  // Core
  "balance-dome-crunch", "balance-dome-plank", "ball-pike", "barbell-zercher-hold",
  "bench-decline-plank-hold", "bench-hollow-hold", "bent-knee-copenhagen-raises", "cocoons",
  "copenhagen-plank", "copenhagen-plank-raises", "dragon-flag", "hanging-pike", "l-sit", "medicine-ball-side-throw",
  "medicine-ball-slam", "pilates-roll-over", "ring-l-sit", "ring-plank", "six-inch-hold",
  "supine-windshield-wipers", "weighted-wall-crunch",
  // Forearms
  "plate-pinch", "ring-dead-hang", "wrist-roller",
  // Glutes and hamstrings
  "balance-dome-glute-bridge", "double-kettlebell-dead-clean", "double-kettlebell-swing-snatch",
  "kettlebell-swing-clean", "nordic-hamstring-curl", "pilates-kneeling-side-kick", "pilates-leg-pull-front",
  "pilates-side-bend", "reverse-tabletop-hip-pulses", "side-lying-hip-adduction", "side-lying-hip-adduction-hold",
  "side-plank-leg-lift", "side-plank-leg-lift-hold",
  // Legs, including balance, rehab and Olympic-lifting specialists
  "balance-dome-single-leg-stand", "balance-dome-squat", "balance-dome-squat-hold", "balance-dome-stand",
  "balance-dome-step-up", "banded-terminal-knee-extension", "barbell-zercher-squat-hold", "clean",
  "db-somersault-squat", "heel-to-toe-walk", "overhead-squat", "reverse-nordic-curl", "shrimp-squat",
  "sissy-squat", "step-up-to-balance", "supported-single-leg-stand", "tandem-stance", "zercher-squat",
  // Shoulders
  "band-shoulder-external-rotation", "behind-the-back-barbell-shrug", "behind-the-neck-press",
  "cable-external-rotation", "cable-y-raise", "clean-and-jerk", "double-kettlebell-dead-split-snatch",
  "double-kettlebell-jerk", "double-kettlebell-split-jerk", "dumbbell-snatch", "dumbbell-windmill",
  "hang-clean", "hang-power-clean", "hang-snatch", "incline-dumbbell-y-raise", "kettlebell-bottoms-up-hold",
  "kettlebell-turkish-get-ups", "kettlebell-windmills", "landmine-single-arm-overhead-hold", "muscle-snatch",
  "one-arm-kettlebell-bottoms-up-press", "prone-y-raise", "snatch", "split-jerk",
  // Triceps
  "crab-dips", "handstand-hold", "handstand-push-ups", "push-jerk", "reverse-plank-dips", "triceps-dip-hold-bench",
] as const;

export const EXERCISE_POPULARITY: Readonly<Record<string, ExercisePopularity>> = Object.fromEntries([
  ...STAPLE_EXERCISE_IDS.map((id) => [id, "staple"] as const),
  ...NICHE_EXERCISE_IDS.map((id) => [id, "niche"] as const),
]);

export function exercisePopularity(id: string): ExercisePopularity {
  return EXERCISE_POPULARITY[id] ?? "common";
}

/** Builder/sort score: a strong preference, never a substitute for part coverage. */
export function exercisePopularityScore(id: string): number {
  return { staple: 30, common: 0, niche: -60 }[exercisePopularity(id)];
}
