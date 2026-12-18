export const SAVED_WORKOUT_PREVIEW_COUNT = 4;

export type WorkoutRecency = {
  lastDoneAt: string | null;
  lastStartedAt?: string | null;
};

function latestUse(workout: WorkoutRecency): string | null {
  const lastDone = workout.lastDoneAt;
  const lastStarted = workout.lastStartedAt ?? null;
  if (!lastDone) return lastStarted;
  if (!lastStarted) return lastDone;
  return lastDone > lastStarted ? lastDone : lastStarted;
}

/** Recently done or started first; never-used workouts keep their incoming order. */
export function sortWorkoutsByRecency<T extends WorkoutRecency>(workouts: readonly T[]): T[] {
  return workouts
    .map((workout, index) => ({ workout, index, usedAt: latestUse(workout) }))
    .sort((a, b) => {
      if (a.usedAt === null && b.usedAt === null) return a.index - b.index;
      if (a.usedAt === null) return 1;
      if (b.usedAt === null) return -1;
      return b.usedAt.localeCompare(a.usedAt) || a.index - b.index;
    })
    .map(({ workout }) => workout);
}

export function savedWorkoutsView<T extends WorkoutRecency>(workouts: readonly T[], expanded: boolean) {
  const ordered = sortWorkoutsByRecency(workouts);
  const showToggle = ordered.length > SAVED_WORKOUT_PREVIEW_COUNT;
  return {
    ordered,
    visible: expanded ? ordered : ordered.slice(0, SAVED_WORKOUT_PREVIEW_COUNT),
    showToggle,
    toggleLabel: showToggle ? (expanded ? "Show less" : `See all ${ordered.length} workouts`) : null,
  };
}
