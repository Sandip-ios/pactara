import { useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMyPlans, usePlans } from "@/components/plans/PlanBits";
import { useStartWorkout } from "@/components/workout/useStartWorkout";
import { useActiveWorkout } from "@/lib/active-workout";
import { getNewHomePlanStatus } from "@/lib/home-today.functions";
import type { TodayPlanInput } from "@/lib/home-today";
import { dayForWeek, dayMinutes } from "@/lib/workout-plans";
import { newToast } from "../new-toast";

/**
 * The member's ready-made plan for today (Home's Today area and My week):
 * its next day, whether it is running, done or checked in, and how to start it.
 */
export function useTodayPlan() {
  const navigate = useNavigate();
  const mine = useMyPlans();
  const catalog = usePlans();
  const planStatus = useQuery({ queryKey: ["new-home-plan-status"], queryFn: () => getNewHomePlanStatus(), staleTime: 30_000 });
  const activeWorkout = useActiveWorkout();
  const starter = useStartWorkout();

  const active = mine.data?.active ?? null;
  const finished = planStatus.data?.completedDay;
  const completedRun = !active && finished ? mine.data?.completed.find((run) => run.id === finished.userPlanId) : null;
  const activePlan = (catalog.data ?? []).find((item) => (active ? item.id === active.planId : item.slug === completedRun?.slug)) ?? null;
  const live = active && activeWorkout?.plan?.userPlanId === active.id;
  const position = finished && !live && (!active || finished.userPlanId === active.id)
    ? finished : active ? { week: active.currentWeek, day: active.nextDay } : null;
  const activeDay = activePlan && position ? dayForWeek(activePlan, position.day, position.week) : null;
  let plan: TodayPlanInput | null = null;
  if (activePlan && activeDay && position) {
    plan = {
      slug: activePlan.slug,
      name: activePlan.name,
      week: position.week,
      day: position.day,
      title: activeDay.title,
      minutes: dayMinutes(activeDay, activePlan),
      coverUrl: activePlan.coverUrl,
      status: live ? "in_progress" : planStatus.data?.checkedInToday ? "checked_in" : planStatus.data?.doneNotCheckedIn ? "done" : "not_started",
      elapsedMinutes: live && activeWorkout ? Math.max(0, Math.floor((Date.now() - activeWorkout.startedAt) / 60000)) : 0,
    };
  }

  const startPlan = async () => {
    if (activeWorkout) {
      await navigate({ to: "/workout/log" });
      return;
    }
    if (!activePlan || !active) return;
    try {
      await starter.startPlan(activePlan, active, { week: active.currentWeek, day: active.nextDay });
    } catch {
      newToast("Couldn't start the workout. Try again.");
    }
  };

  return {
    plan,
    /** A plan run is under way (not just a finished day shown for today). */
    hasActive: !!active,
    checkedInToday: planStatus.data?.checkedInToday ?? false,
    loading: mine.isLoading || catalog.isLoading || planStatus.isLoading,
    activeWorkout,
    startPlan,
  };
}
