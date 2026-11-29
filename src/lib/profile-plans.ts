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