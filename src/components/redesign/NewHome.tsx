import { getPersonalStreak } from "@/lib/personal-streak.functions";
import { PullToRefresh } from "@/components/PullToRefresh";
import { refetchKeys } from "@/lib/pull-to-refresh";
import { useEffect, useState } from "react";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getGroupsToday } from "@/lib/group-today.functions";
import { crewPageCounts } from "@/lib/group-today-view";
import { newActivityUnreadOptions } from "./social-query";
import { useMyPlans, usePlans } from "@/components/plans/PlanBits";
import { beginNewCheckInForGroups } from "@/lib/redesign-checkin";
import { useOpenAtTop } from "@/lib/use-open-at-top";
import { useStatusBarScrollToTop } from "@/lib/status-bar-scroll";
import { useClaimSharedWorkout } from "@/components/workout/useClaimSharedWorkout";
import { useOpenSharedPlan } from "@/components/plans/useOpenSharedPlan";
import { useClaimInstagramImport } from "./import/useClaimInstagramImport";
import { useOpenSharedMealPlan } from "@/components/plans/useOpenSharedMealPlan";
import { useStartWorkout } from "@/components/workout/useStartWorkout";
import { useActiveWorkout } from "@/lib/active-workout";
import { dayForWeek, dayMinutes } from "@/lib/workout-plans";
import { cancelNewHomeRest, getNewHomePlanStatus } from "@/lib/home-today.functions";
import { selectTodayState, type TodayPlanInput } from "@/lib/home-today";
import { getTodayMeal } from "@/lib/today-meal.functions";
import { localToday } from "@/lib/meal-plans/plan-view";
import { useMealPlansEnabled } from "@/hooks/use-meal-plans";
import { NewNotifBanner } from "./NewNotifBanner";
import { PostingStrip } from "./post/PostingStrip";
import { HOME_INITIAL_TAB, showHomeToday, type HomeTab } from "@/lib/home-feed";
import { HomeSocialFeed } from "./HomeSocialFeed";
import { NewTodayCard } from "./NewTodayCard";
import { PactCompleteCard } from "./home/PactCompleteCard";
import { crewsPactOver, crewsStillCounting } from "@/lib/pact-cycle";
import { DailyWorkoutCard } from "./home/DailyWorkoutCard";
import { WhatsOnYourMindRow } from "./home/WhatsOnYourMindRow";
import { newToast } from "./new-toast";
import { GetStartedCard } from "./home/GetStartedCard";
import { WidgetPromptSheet } from "@/components/widget/WidgetPromptSheet";
import { WorkoutMatchIntroOnHome } from "./intro/WorkoutMatchIntroSheet";

export function NewHome() {
  const navigate = useNavigate();
  const router = useRouter();
  // Warm the header destinations' code and data once Home is idle, so taps open instantly.
  useEffect(() => {
    const warm = () => { void router.preloadRoute({ to: "/groups" }).catch(() => {}); void router.preloadRoute({ to: "/activity" }).catch(() => {}); };
    if (typeof window.requestIdleCallback === "function") { const id = window.requestIdleCallback(warm, { timeout: 3000 }); return () => window.cancelIdleCallback(id); }
    const t = window.setTimeout(warm, 1500); return () => window.clearTimeout(t);
  }, [router]);
  const queryClient = useQueryClient();
  const scrollRef = useOpenAtTop<HTMLDivElement>();
  useStatusBarScrollToTop();
  useClaimSharedWorkout();
  useOpenSharedPlan();
  useClaimInstagramImport();
  useOpenSharedMealPlan();
  const crewsQuery = useQuery({ queryKey: ["groups-today"], queryFn: () => getGroupsToday(), staleTime: 30_000 });
  const { data: notifications } = useQuery(newActivityUnreadOptions);
  const mine = useMyPlans();
  const catalog = usePlans();
  const planStatus = useQuery({ queryKey: ["new-home-plan-status"], queryFn: () => getNewHomePlanStatus(), staleTime: 30_000 });
  const mealsOn = useMealPlansEnabled();
  const mealToday = localToday();
  const mealQuery = useQuery({ queryKey: ["today-meal", mealToday], queryFn: () => getTodayMeal({ data: { today: mealToday } }), staleTime: 30_000, enabled: mealsOn });
  const activeWorkout = useActiveWorkout();
  const starter = useStartWorkout();
  const cancelRest = useServerFn(cancelNewHomeRest);
  const [tab, setTab] = useState<HomeTab>(HOME_INITIAL_TAB);
  const noCrews = !!crewsQuery.data && crewsStillCounting(crewsQuery.data.groups ?? []).length === 0;
  const personal = useQuery({ queryKey: ["personal-streak"], queryFn: () => getPersonalStreak(), staleTime: 30_000, enabled: noCrews });

  const allCrews = crewsQuery.data?.groups ?? [];
  const finishedPacts = crewsPactOver(allCrews);
  const crews = crewsStillCounting(allCrews).map((group) => {
    const counts = crewPageCounts(group.members);
    const me = group.members.find((member) => member.isYou);
    return {
      id: group.id,
      name: group.name,
      checkedIn: me?.status === "done",
      cover: me?.coverKind ?? null,
      checkedInCount: counts.done,
      dueCount: counts.due,
      isPublic: group.isPublic,
      ...(group.pactPhase === "last_day" ? { lastDay: true } : {}),
    };
  });

  const active = mine.data?.active ?? null;
  const finished = planStatus.data?.completedDay;
  const completedRun = !active && finished ? mine.data?.completed.find(run => run.id === finished.userPlanId) : null;
  const activePlan = (catalog.data ?? []).find(item => active ? item.id === active.planId : item.slug === completedRun?.slug) ?? null;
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

  if (!plan && planStatus.data?.checkedInToday) {
    plan = { slug: "", name: "", week: 1, day: 1, title: "", minutes: "", coverUrl: null, status: "checked_in", elapsedMinutes: 0 };
  }

  const planLoading = mine.isLoading || catalog.isLoading || planStatus.isLoading;
  // A failed or loading meal call just leaves the meal row out; it never blocks the card.
  const meal = mealsOn && mealQuery.isSuccess ? mealQuery.data : null;
  const selection = selectTodayState({
    status: crewsQuery.isError ? "error" : crewsQuery.isLoading || !crewsQuery.data || planLoading ? "loading" : "ready",
    crews,
    plan,
    meal,
    mealPending: mealsOn && mealQuery.isPending,
  });

  const openCheckIn = (ids: string[]) => {
    const first = ids[0];
    if (!first) return;
    beginNewCheckInForGroups(ids, first, null);
    void navigate({ to: "/check-in" });
  };
  const checkInAnyway = async (ids: string[]) => {
    try {
      await cancelRest({ data: { groupIds: ids } });
      queryClient.removeQueries({ queryKey: ["rest-day-info"] });
      await queryClient.invalidateQueries({ queryKey: ["groups-today"] });
      openCheckIn(ids);
    } catch {
      newToast("Couldn't open check-in. Try again.");
    }
  };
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

  return (
    <div ref={scrollRef} data-scroll-root className="redesign-step3 fixed inset-0 overflow-y-auto overscroll-none bg-[var(--new-bg)] pb-[calc(104px+env(safe-area-inset-bottom))] text-[var(--new-ink)]">
      <header className="flex items-center justify-between bg-[var(--new-white)] px-5 pb-3 pt-new-top">
        <h1 className="text-[24px] font-extrabold tracking-[-0.5px]"><span className="text-[var(--new-purple-text)]">P</span>actara</h1>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" className="h-11 w-11 rounded-full bg-[var(--new-control)]" aria-label="Search" asChild><Link to="/groups"><Search className="!size-5" /></Link></Button>
          <Button variant="ghost" size="icon" className="relative h-11 w-11 rounded-full bg-[var(--new-control)]" aria-label="Activity" asChild><Link to="/activity"><Bell className="!size-5" />{(notifications?.total ?? 0) > 0 && <span className="absolute right-2.5 top-2 h-2 w-2 rounded-full bg-[var(--new-red)]" />}</Link></Button>
        </div>
      </header>
      <nav className="new-home-tabs" role="tablist" aria-label="Home feed">
        {(["following", "for-you"] as const).map((value) => <Button key={value} variant="ghost" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{value === "following" ? "Following" : "For you"}</Button>)}
      </nav>
      <PullToRefresh scrollRef={scrollRef} onRefresh={() => refetchKeys(queryClient, [["groups-today"], ["new-activity-unread"], ["new-home-plan-status"], ["today-meal"], ["home-suggestions"], ["home-social-posts", tab]])}>
      {showHomeToday(tab) && <WhatsOnYourMindRow />}
      <PostingStrip />
      {crewsQuery.data && <NewNotifBanner crewNames={crewsQuery.data.groups.map((group) => group.name)} />}
      {showHomeToday(tab) && (
        <NewTodayCard
          selection={selection}
          crews={crews}
          plan={plan}
          meal={meal}
          onOpenMeal={(m) => void navigate({ to: "/meal-plans/$slug", params: { slug: m.slug }, search: { view: "day", week: m.week, day: m.day } })}
          onRetry={() => void crewsQuery.refetch()}
          onOpenCrew={(groupId) => void navigate({ to: "/crews/$groupId", params: { groupId } })}
          onCheckIn={openCheckIn}
          onCheckInAnyway={(ids) => void checkInAnyway(ids)}
          onStartCrew={() => void navigate({ to: "/new-pactara" })}
          {...(personal.data?.streak ? { personalStreak: personal.data.streak } : {})}
          onStartPlan={startPlan}
          onResumePlan={() => void navigate({ to: "/workout/log" })}
          top={finishedPacts.length ? finishedPacts.map((crew) => <PactCompleteCard key={crew.id} crew={crew} />) : null}
        />
      )}
      {showHomeToday(tab) && !active && !mine.isLoading && <DailyWorkoutCard />}
      {showHomeToday(tab) && <GetStartedCard />}
      <HomeSocialFeed tab={tab} />
      </PullToRefresh>
      <WidgetPromptSheet />
      <WorkoutMatchIntroOnHome />
    </div>
  );
}
