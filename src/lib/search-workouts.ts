/**
 * Discover search Workouts section: name matches plus workouts whose
 * exercises work the searched muscle, ranked by how much of the workout
 * targets it, with the muscle line and angle coverage. Pure.
 */
import type { DiscoverCard } from "./discover-workouts";
import { angleCardGroup, coveragePill, workoutMuscleLine, workoutMuscleMatch, type CoveragePill, type Understood } from "./exercise-search";

export type SearchWorkout = DiscoverCard & { muscleLine: string; coverage: CoveragePill | null };

const EQUIP_OK: Record<string, DiscoverCard["equipment"][]> = {
  bodyweight: ["home"],
  dumbbell: ["dumbbells", "home"],
  band: ["home"],
  kettlebell: ["home", "dumbbells"],
  barbell: ["gym"],
  cable: ["gym"],
  machine: ["gym"],
};

export function rankSearchWorkouts(all: readonly DiscoverCard[], nameMatches: readonly DiscoverCard[], u: Understood): SearchWorkout[] {
  const muscle = u.groups.length > 0 || !!u.angle;
  const group = angleCardGroup(u);
  const fits = (c: DiscoverCard) => !u.equipment || u.equipment.some((e) => (EQUIP_OK[e] ?? []).includes(c.equipment));
  const scored = muscle
    ? all
        .filter((c) => c.exercises > 0 && fits(c))
        .map((c) => ({ c, m: workoutMuscleMatch(c.tags ?? [], u.groups, u.angle) }))
        .filter((x) => x.m.share > 0)
        .filter((x) => !u.words.length || u.words.every((w) => (x.c.name + " " + x.c.exerciseNames.join(" ")).toLowerCase().includes(w)))
        .sort((x, y) => y.m.share - x.m.share || y.m.covered.length - x.m.covered.length || y.c.saves - x.c.saves)
    : [];
  const seen = new Set<string>();
  const out: SearchWorkout[] = [];
  const push = (c: DiscoverCard, covered: string[]) => {
    if (seen.has(c.code)) return;
    seen.add(c.code);
    out.push({ ...c, muscleLine: workoutMuscleLine(c.tags ?? []), coverage: group ? coveragePill(group, covered) : null });
  };
  for (const x of scored) push(x.c, x.m.covered);
  for (const c of nameMatches) push(c, group ? workoutMuscleMatch(c.tags ?? [], [group], null).covered : []);
  return out;
}
