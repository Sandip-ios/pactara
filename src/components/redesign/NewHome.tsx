import { getPersonalStreak } from "@/lib/personal-streak.functions";
import { PullToRefresh } from "@/components/PullToRefresh";
import { refetchKeys } from "@/lib/pull-to-refresh";
import { useEffect, useState } from "react";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bell, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { groupsTodayQuery } from "@/lib/new-home-queries";
import { crewPageCounts } from "@/lib/group-today-view";
import { newActivityUnreadOptions } from "./social-query";
import { beginNewCheckInForGroups } from "@/lib/redesign-checkin";
import { useOpenAtTop } from "@/lib/use-open-at-top";
import { useStatusBarScrollToTop } from "@/lib/status-bar-scroll";
import { useClaimSharedWorkout } from "@/components/workout/useClaimSharedWorkout";
import { useOpenSharedPlan } from "@/components/plans/useOpenSharedPlan";
import { useClaimInstagramImport } from "./import/useClaimInstagramImport";
import { useClaimSharedMeal } from "./import/useClaimSharedMeal";
import { useOpenSharedMealPlan } from "@/components/plans/useOpenSharedMealPlan";
import { cancelNewHomeRest } from "@/lib/home-today.functions";
import { selectTodayState } from "@/lib/home-today";
import { HomeTodayTiles } from "./home/HomeTodayTiles";
import { useTodayPlan } from "./home/useTodayPlan";
import { NewNotifBanner } from "./NewNotifBanner";
import { PostingStrip } from "./post/PostingStrip";
import { HOME_INITIAL_TAB, showHomeToday, type HomeTab } from "@/lib/home-feed";
import { HomeSocialFeed } from "./HomeSocialFeed";
import { NewTodayCard } from "./NewTodayCard";
import { PactCompleteCard } from "./home/PactCompleteCard";
import { crewsPactOver, crewsStillCounting } from "@/lib/pact-cycle";
import { WhatsOnYourMindRow } from "./home/WhatsOnYourMindRow";
import { HOME_WARM_WAVES } from "@/lib/tab-pending";
import { newToast } from "./new-toast";
import { WidgetPromptSheet } from "@/components/widget/WidgetPromptSheet";
import { FeatureIntrosOnHome } from "./intro/FeatureIntrosOnHome";
import { homeTilesIn, whenHomeShowing } from "@/lib/home-showing";
import { homeFeedQuery } from "@/lib/new-home-queries";

export function NewHome() {
  const navigate = useNavigate();
  const router = useRouter();
  // Warm the header and bottom-bar destinations' code and data once Home is idle, so taps open instantly.
  // In waves, so the later ones never crowd out Home's own photos and feed on a slow connection.
  useEffect(() => {
    const warm = () => whenHomeShowing(() => { void HOME_WARM_WAVES.reduce<Promise<unknown>>((done, wave) => done.then(() => Promise.all(wave.map((to) => router.preloadRoute({ to }).catch(() => {})))), Promise.resolve()); });
    if (typeof window.requestIdleCallback === "function") { const id = window.requestIdleCallback(warm, { timeout: 3000 }); return () => window.cancelIdleCallback(id); }
    const t = window.setTimeout(warm, 1500); return () => window.clearTimeout(t);
  }, [router]);
  const queryClient = useQueryClient();
  const scrollRef = useOpenAtTop<HTMLDivElement>();
  useStatusBarScrollToTop();
  useClaimSharedWorkout();
  useOpenSharedPlan();
  useClaimInstagramImport();
  useClaimSharedMeal();
  useOpenSharedMealPlan();
  const crewsQuery = useQuery(groupsTodayQuery);
  const { data: notifications } = useQuery(newActivityUnreadOptions);
  const todayPlan = useTodayPlan();
  // "Home is showing" (src/lib/home-showing.ts): the tiles and the feed's first page are in, or failed.
  const feedSettled = useInfiniteQuery({ ...homeFeedQuery(HOME_INITIAL_TAB), notifyOnChangeProps: ["status"] }).status !== "pending";
  useEffect(() => { if (!crewsQuery.isLoading && !todayPlan.loading && feedSettled) homeTilesIn(); }, [crewsQuery.isLoading, todayPlan.loading, feedSettled]);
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
      ...(typeof group.myRestLeft === "number" ? { restLeft: group.myRestLeft } : {}),
      ...(group.pactPhase === "last_day" ? { lastDay: true } : {}),
    };
  });

  // The crew line only needs the crews; workouts and meals have their own tiles.
  const selection = selectTodayState({
    status: crewsQuery.isError ? "error" : crewsQuery.isLoading || !crewsQuery.data ? "loading" : "ready",
    crews,
    plan: null,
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

  return (
    <div ref={scrollRef} data-scroll-root className="redesign-step3 fixed inset-0 overflow-y-auto overscroll-none bg-[var(--new-bg)] pb-[calc(104px+env(safe-area-inset-bottom))] text-[var(--new-ink)]">
      <header className="flex items-center justify-between bg-[var(--new-white)] px-5 pb-3 pt-new-top">
        <h1 className="text-[24px] font-extrabold tracking-[-0.5px]"><span className="text-[var(--new-purple-text)]">P</span>actara</h1>
        <div className="flex gap-2">
          <Button variant="ghost" size="icon" className="h-11 w-11 rounded-full bg-[var(--new-control)]" aria-label="Search" asChild><Link to="/groups" search={{ search: 1 }}><Search className="!size-5" /></Link></Button>
          <Button variant="ghost" size="icon" className="relative h-11 w-11 rounded-full bg-[var(--new-control)]" aria-label="Activity" asChild><Link to="/activity"><Bell className="!size-5" />{(notifications?.total ?? 0) > 0 && <span className="absolute right-2.5 top-2 h-2 w-2 rounded-full bg-[var(--new-red)]" />}</Link></Button>
        </div>
      </header>
      <nav className="new-home-tabs" role="tablist" aria-label="Home feed">
        {(["following", "for-you"] as const).map((value) => <Button key={value} variant="ghost" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{value === "following" ? "Following" : "For you"}</Button>)}
      </nav>
      <PullToRefresh scrollRef={scrollRef} onRefresh={() => refetchKeys(queryClient, [["groups-today"], ["new-activity-unread"], ["new-home-plan-status"], ["today-meal"], ["meal-tile"], ["daily-workout"], ["home-suggestions"], ["home-social-posts", tab]])}>
      {showHomeToday(tab) && <WhatsOnYourMindRow />}
      <PostingStrip />
      {crewsQuery.data && <NewNotifBanner crewNames={crewsQuery.data.groups.map((group) => group.name)} />}
      {showHomeToday(tab) && finishedPacts.length > 0 && (
        <section aria-label="Pact complete" className="mx-3 mt-3 space-y-2.5 rounded-[20px] bg-[var(--new-white)] p-3.5">
          {finishedPacts.map((crew) => <PactCompleteCard key={crew.id} crew={crew} />)}
        </section>
      )}
      {showHomeToday(tab) && <HomeTodayTiles todayPlan={todayPlan} checkedIn={crews.some((crew) => crew.checkedIn)} />}
      {showHomeToday(tab) && (
        <NewTodayCard
          selection={selection}
          crews={crews}
          onRetry={() => void crewsQuery.refetch()}
          onOpenCrew={(groupId) => void navigate({ to: "/crews/$groupId", params: { groupId } })}
          onCheckIn={openCheckIn}
          onCheckInAnyway={(ids) => void checkInAnyway(ids)}
          onStartCrew={() => void navigate({ to: "/new-pactara" })}
          {...(personal.data?.streak ? { personalStreak: personal.data.streak } : {})}
        />
      )}
      <HomeSocialFeed tab={tab} />
      </PullToRefresh>
      <WidgetPromptSheet />
      <FeatureIntrosOnHome />
    </div>
  );
}
