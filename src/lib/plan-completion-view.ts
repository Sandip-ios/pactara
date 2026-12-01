/** Completion is separate from proof. Crew copies never make another completed day. */
export type PlanCompletionLog = {
  user_plan_id: string;
  week: number;
  day_number: number;
  completed_at: string;
  check_in_id: string | null;
};

export function latestPlanCompletion(logs: PlanCompletionLog[], userPlanId?: string) {
  const relevant = userPlanId ? logs.filter(log => log.user_plan_id === userPlanId) : logs;
  const latest = [...relevant].sort((a, b) => b.completed_at.localeCompare(a.completed_at) || b.week - a.week || b.day_number - a.day_number)[0];
  if (!latest) return null;
  return {
    userPlanId: latest.user_plan_id,
    week: latest.week,
    day: latest.day_number,
    checkedIn: relevant.some(log => log.user_plan_id === latest.user_plan_id && log.week === latest.week && log.day_number === latest.day_number && log.check_in_id != null),
  };
}
