/**
 * The cache entry of a saved workout's page. In a file of its own: screens that only clear it
 * (Discover's picks) must not download the whole workout page with it.
 */
export const workoutPageKey = (id: string) => ["new-workout-page", id] as const;
