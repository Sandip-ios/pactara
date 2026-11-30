import { planToday } from "./meal-plans/plan-view";

/** Profile status uses the same stored status/week and paused_at as getMyPlans/NewPlanPage. */
export type ProfilePlanStatus =
  | { state: 'current' | 'paused'; week: number }
  | { state: 'finished'; finishedAt: string | null }
  | { state: 'ended'; endedWeek?: number };

export function profilePlanStatus(run: { status: string; current_week: number | null; paused_at: string | null; completed_at: string | null }): ProfilePlanStatus {
  if (run.status === 'active') return { state: run.paused_at ? 'paused' : 'current', week: run.current_week ?? 1 };
  if (run.status === 'completed') return { state: 'finished', finishedAt: run.completed_at };
  return { state: 'ended', ...(run.current_week && run.current_week > 0 ? { endedWeek: run.current_week } : {}) };
}

export function distinctPlanStarters(rows: readonly { plan_id: string; user_id: string }[]): Map<string, number> {
  const people = new Map<string, Set<string>>();
  for (const row of rows) {
    const set = people.get(row.plan_id) ?? new Set<string>();
    set.add(row.user_id);
    people.set(row.plan_id, set);
  }
  return new Map([...people].map(([id, users]) => [id, users.size]));
}

export function profilePlanPriority(state: ProfilePlanStatus['state']): number {
  return state === 'current' || state === 'paused' ? 0 : 1;
}
/** Legacy profile plan links now open the combined Workouts tab. */
export type ProfileTab = 'checkins' | 'posts' | 'workouts' | 'meals';
export function parseProfileTab(value: unknown): ProfileTab | null {
  if (value === 'plans') return 'workouts';
  return value === 'checkins' || value === 'posts' || value === 'workouts' || value === 'meals' ? value : null;
}

/** Meal-plan storage retains only the current run, replacing it on a new start. */
export function profileMealPlanStatus(startedOn: string, today: string, weeks: number): { state: 'current'; week: number } {
  return { state: 'current', week: planToday(startedOn, today, weeks).week };
}

/** Wait for both reads before showing either section. */
export function profileSections(plans: readonly unknown[] | undefined, items: readonly unknown[] | undefined) {
  const ready = plans !== undefined && items !== undefined;
  return { ready, plans: ready && plans.length > 0, items: ready && items.length > 0, empty: ready && plans.length === 0 && items.length === 0 };
}
