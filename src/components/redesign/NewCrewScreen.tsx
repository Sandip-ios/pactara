import { PullToRefresh } from "@/components/PullToRefresh";
import { refetchKeys } from "@/lib/pull-to-refresh";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, Flame, Lock, Moon, Snowflake } from "lucide-react";
import { getGroupsToday, type GroupToday, type MemberToday } from "@/lib/group-today.functions";
import { getHomeCrew, type HomeCrewMember } from "@/lib/home-crew.functions";
import { crewPageCanNudge, crewPageCounts, crewPageStatus } from "@/lib/group-today-view";
import { checkedInSubline, crewShowedUpLine, redesignWeekCell } from "@/lib/redesign-crew-view";
import { usePartnerState } from "@/hooks/use-partner-state";
import { relationForGroup } from "@/lib/group-display";
import { crewIsSolo } from "@/lib/crews-page";
import { elapsedLabel, NudgeButton } from "@/components/groups/AccountabilityBits";
import { FeedList } from "@/components/feed/FeedList";
import { getCrewSocialPosts } from "@/lib/posts.functions";
import { useGroupFeed } from "@/components/feed/use-group-feed";
import { FeedContext } from "@/components/feed/feed-context";
import { isVideoUrl } from "@/components/feed/FeedMedia";
import { MediaLightbox } from "@/components/MediaLightbox";
import { useCheers } from "@/components/TimelineCard";
import { GroupChatView } from "@/routes/_authenticated/chat.$groupId";
import { CrewAvatar, CrewAvatarOverlap } from "./CrewAvatars";
import { MemberProfileLink } from "@/components/profile/MemberProfileLink";
import type { FeedItem } from "@/lib/daily-posts.functions";
import type { CheckInNode } from "@/lib/feed-days";
import { useOpenAtTop } from "@/lib/use-open-at-top";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";
import { useStatusBarScrollToTop } from "@/lib/status-bar-scroll";
import { NewSheet, NewSheetButton, NewSheetChip } from "./NewSheet";
import { NewCrewHeader } from "./NewCrewHeader";
import { beginNewCheckIn } from "@/lib/redesign-checkin";
import { useServerFn } from "@tanstack/react-start";
import { completeCrewJoinGoal, getCrewJoinGoal } from "@/lib/crew-join.functions";
import { NewPactBanner } from "./NewPactBanner";
import { pactStatusOptions } from "./pact-query";
import { JOIN_GOAL_MAX } from "@/lib/crew-join";
import { Button } from "@/components/ui/button";
import { newToastApi as toast } from "./new-toast";
import { ACTIVITY_UNAVAILABLE } from "@/lib/activity-deeplink";
import { useCrewChatViewport } from "./use-crew-chat-viewport";
import { NewCrewDiscoveryPrompt } from "./NewCrewDiscoveryPrompt";
import { publicTodayLine, recentCheckIns } from "@/lib/public-crew";

const BG = "#F5F2EE";
const INK = "#1C1917";
const MUTED = "#57534E";
const PURPLE = "#7C3AED";
const GREEN = "#15803D";
const WEEK_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

type Tab = "today" | "posts" | "chat";
type MediaState = { src: string; kind: "image" | "video" } | null;

function clock(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }).toLowerCase();
}

function avatarMember(member: MemberToday | HomeCrewMember) {
  return { id: member.userId, name: member.name, avatarUrl: member.avatarUrl, avatarColor: member.avatarColor };
}

export function NewCrewScreen({ groupId }: { groupId: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const router = useRouter();
  const searchStr = useRouterState({ select: state => state.location.searchStr });
  const scrollRef = useOpenAtTop<HTMLDivElement>();
  useStatusBarScrollToTop();
  const [deepLink, setDeepLink] = useState<{ post: string; comments: boolean; comment: string | null; checkIn: string | null } | null>(() => {
    if (typeof window === "undefined") return null;
    const query = new URLSearchParams(window.location.search);
    const post = query.get("post");
    return post ? { post, comments: query.get("comments") === "1" || Boolean(query.get("comment")), comment: query.get("comment"), checkIn: query.get("checkin") } : null;
  });
  const [fromActivity, setFromActivity] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("from") === "activity");
  const [tab, setTab] = useState<Tab>(() => {
    if (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("post")) return "posts";
    const value = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("crewTab") : null;
    return value === "chat" || value === "today" ? value : "posts";
  });
  // Activity rows and new-version pushes share this exact Posts-tab target.
  // Consume the URL after storing it so tapping the same row again still works.
  useEffect(() => {
    const query = new URLSearchParams(searchStr || (typeof window !== "undefined" ? window.location.search : ""));
    const requestedTab = query.get("crewTab");
    if (requestedTab === "chat" || requestedTab === "posts" || requestedTab === "today") setTab(requestedTab);
    const post = query.get("post");
    if (!post) return;
    setDeepLink({ post, comments: query.get("comments") === "1" || Boolean(query.get("comment")), comment: query.get("comment"), checkIn: query.get("checkin") });
    setFromActivity(query.get("from") === "activity");
    setTab("posts");
    void navigate({ to: "/crews/$groupId", params: { groupId }, search: { crewTab: "posts" }, replace: true });
  }, [searchStr, groupId, navigate]);
  // The design hides the bottom bar in Chat so the composer sits at the bottom.
  useHideBottomTabs(tab === "chat", false);
  const [streakOpen, setStreakOpen] = useState(false);
  const [media, setMedia] = useState<MediaState>(null);

  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey: ["groups-today"],
    queryFn: () => getGroupsToday(),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  const { data: homeCrew } = useQuery({
    queryKey: ["home-crew", groupId],
    queryFn: () => getHomeCrew({ data: { groupId } }),
    staleTime: 30_000,
  });
  const { data: partnerState } = usePartnerState();
  const crewPosts = useQuery({
    queryKey: ["crew-social-posts", groupId],
    queryFn: () => getCrewSocialPosts({ data: { groupId, since: new Date(Date.now() - 90 * 86400_000).toISOString() } }),
    staleTime: 30_000,
  });
  const { data: joinGoal } = useQuery({ queryKey: ["crew-join-goal", groupId], queryFn: () => getCrewJoinGoal({ data: { groupId } }), staleTime: 60_000 });
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalAnswered, setGoalAnswered] = useState(false);
  const [goalText, setGoalText] = useState("");
  const [goalBusy, setGoalBusy] = useState(false);
  const finishGoal = useServerFn(completeCrewJoinGoal);
  useEffect(() => { if (joinGoal?.show && !goalAnswered) setGoalOpen(true); }, [joinGoal?.show, goalAnswered]);
  const answerGoal = async (goal: string | null) => {
    setGoalBusy(true);
    try { await finishGoal({ data: { groupId, goal } }); } catch { /* the prompt comes back next visit */ }
    setGoalBusy(false);
    setGoalOpen(false);
    setGoalAnswered(true);
  };
  const groupFeed = useGroupFeed(groupId, { staleTime: 30_000 });
  const { data: pact } = useQuery(pactStatusOptions(groupId));
  // First visit after the last day: the Pact done screen, once per member per pact.
  useEffect(() => {
    if (pact?.done && !pact.doneSeen) navigate({ to: "/crews/$groupId/pact-done", params: { groupId }, replace: true });
  }, [pact?.done, pact?.doneSeen, groupId, navigate]);

  useEffect(() => {
    localStorage.setItem("active-group-id", groupId);
  }, [groupId]);

  const group = data?.groups.find((item) => item.id === groupId);
  const membershipChecks = useRef(new Set<string>());
  const [membershipChecked, setMembershipChecked] = useState<string | null>(null);
  useEffect(() => {
    if (!data || group || isFetching || membershipChecks.current.has(groupId)) return;
    // A cached nonmember result is not enough to redirect after joining.
    membershipChecks.current.add(groupId);
    void refetch({ cancelRefetch: false }).finally(() => {
      setMembershipChecked(groupId);
    });
  }, [data, group, groupId, isFetching, refetch]);
  const chatViewport = useCrewChatViewport(tab === "chat" && !!group, scrollRef);
  const relation = relationForGroup(groupId, partnerState);
  const displayName = relation?.name ?? group?.name ?? "Crew";
  const me = group?.members.find((member) => member.isYou);
  const viewerDone = !!me && crewPageStatus(me) === "done";
  const counts = group ? crewPageCounts(group.members) : { done: 0, due: 0 };
  const feedMe = groupFeed.feed?.meta?.members.find((member) => member.isMe) ?? null;

  const checkIn = () => {
    beginNewCheckIn(groupId, groupId);
    navigate({ to: "/check-in" });
  };

  if (isLoading || !data || (!group && (isFetching || membershipChecked !== groupId))) {
    return <div className="fixed inset-0" style={{ background: BG }} aria-label="Loading crew" />;
  }

  if (!group) {
    // Not a member: the not-joined view decides what this crew can show.
    return <NotMemberRedirect groupId={groupId} />;
  }
  return (
    <FeedContext.Provider value={{ me: feedMe, weeklyTarget: homeCrew?.weeklyTarget ?? 5 }}>
      <div ref={scrollRef} data-scroll-root className={`redesign-step3 fixed w-full overscroll-none ${tab === "chat" ? "inset-x-0 top-0 flex flex-col overflow-hidden h-dvh" : "inset-0 overflow-y-auto pb-[calc(24px+env(safe-area-inset-bottom)+var(--workout-bar-pad,0px))]"}`} style={{ background: BG, color: INK, fontFamily: "Inter, system-ui, sans-serif", ...(chatViewport ? { height: chatViewport.height, top: 0, transform: chatViewport.top ? `translateY(${chatViewport.top}px)` : undefined, transition: "height 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)" } : {}) }}>
          <NewCrewHeader group={group} groups={data.groups} tab={tab} name={displayName} pact={pact ?? null} viewerDone={viewerDone} scrollRef={scrollRef} onCheckIn={checkIn} onBack={() => { if (fromActivity && router.history.canGoBack()) router.history.back(); else void navigate({ to: "/crews" }); }}>
          <div className="grid grid-cols-3 border-b" style={{ borderColor: "#E7E3DE" }} role="tablist" aria-label="Crew sections">
            {(["posts", "today", "chat"] as const).map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={tab === item}
                onClick={() => { setTab(item); void navigate({ to: "/crews/$groupId", params: { groupId }, search: { crewTab: item }, replace: true }); }}
                className="relative h-12 text-[15px] capitalize"
                style={{ color: tab === item ? "#6D28D9" : MUTED, fontWeight: tab === item ? 700 : 600 }}
              >
                {item}
                {tab === item && <span className="absolute inset-x-0 bottom-[-1px] h-[3px]" style={{ background: PURPLE }} aria-hidden />}
              </button>
            ))}
          </div>
        </NewCrewHeader>

        {tab === "today" && (
          <PullToRefresh scrollRef={scrollRef} onRefresh={() => refetchKeys(queryClient, [["groups-today"], ["home-crew", groupId], ["pact-status", groupId], ["crew-cover", groupId]])}>
          {group.isPublic ? (
          <main>
            {pact && <NewPactBanner groupId={groupId} crewName={displayName} ownerName={(group.members.find((m) => m.userId === pact.ownerId)?.name ?? "The owner").trim().split(/\s+/)[0] ?? "The owner"} status={pact} />}
            <PublicToday group={group} home={homeCrew?.members} items={groupFeed.feed?.items ?? []} onOpenMedia={setMedia} />
          </main>
          ) : (
          <main>
            {pact && <NewPactBanner groupId={groupId} crewName={displayName} ownerName={(group.members.find((m) => m.userId === pact.ownerId)?.name ?? "The owner").trim().split(/\s+/)[0] ?? "The owner"} status={pact} />}
            <section className="m-4 rounded-[20px] bg-white p-4">
              <h2 className="text-[28px] font-extrabold leading-tight">{counts.done} of {counts.due} checked in</h2>
              <p className="mt-2 text-[15px] leading-[1.45]" style={{ color: MUTED }}>{crewShowedUpLine(counts.done, counts.due, viewerDone)}</p>
              <button type="button" onClick={() => setStreakOpen(true)} className="mt-4 flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-extrabold" style={{ background: "#FFEDE0", color: "#9A3412" }}>
                <Flame size={16} style={{ color: "#EA580C" }} fill="#EA580C" aria-hidden />
                {group.groupStreak > 0 ? `${group.groupStreak}-day crew streak` : "Crew streak starts today"}
                <ChevronRight size={16} aria-hidden />
              </button>

            </section>

            <SectionLabel>THIS WEEK</SectionLabel>
            {homeCrew ? <WeekCard crew={homeCrew.members} /> : <div className="mx-4 h-40 animate-pulse rounded-[20px] bg-white" aria-label="Loading this week" />}

            <SectionLabel>WHERE EVERYONE STANDS</SectionLabel>
            <section className="mx-4 overflow-hidden rounded-[20px] bg-white">
              {youLast(group.members).map((member, index) => (
                <MemberRow
                  key={member.userId}
                  member={member}
                  home={homeCrew?.members.find((item) => item.userId === member.userId)}
                  groupId={group.id}
                  items={groupFeed.feed?.items ?? []}
                  divider={index > 0}
                  onOpenMedia={setMedia}
                />
              ))}
            </section>
          </main>
          )}
          </PullToRefresh>
        )}

        {tab === "posts" && (
          <PullToRefresh scrollRef={scrollRef} onRefresh={() => refetchKeys(queryClient, [["group-feed", groupId], ["crew-social-posts", groupId], ["groups-today"], ["home-crew", groupId], ["pact-status", groupId]])}>
          <main className="pb-2">
            <FeedList
              items={groupFeed.feed?.items}
              meta={groupFeed.feed?.meta}
              loading={groupFeed.isPending}
              refreshFailed={groupFeed.refreshFailed}
              onRetry={() => void groupFeed.refetch()}
              groupId={group.id}
              solo={crewIsSolo(group) || relation?.kind === "solo"}
              hasMore={groupFeed.hasMore}
              loadingMore={groupFeed.loadingMore}
              loadMoreFailed={groupFeed.loadMoreFailed}
              onLoadMore={groupFeed.loadMore}
              todayCounts={{ inCount: counts.done, dueCount: counts.due }}
              publicCrew={group.isPublic}
              variant="redesign"
              socialPosts={crewPosts.data}
              deepLinkPost={deepLink?.post}
              deepLinkComments={deepLink?.comments}
              deepLinkComment={deepLink?.comment}
              deepLinkCheckIn={deepLink?.checkIn}
              onDeepLinkMissing={() => {
                toast.error(ACTIVITY_UNAVAILABLE);
                void navigate({ to: "/activity", replace: true });
              }}
            />
          </main>
          </PullToRefresh>
        )}

        {tab === "chat" && <main className="flex min-h-0 flex-1 overflow-hidden"><PullToRefresh scrollRef={scrollRef} className="flex min-h-0 flex-1 flex-col overflow-hidden" contentClassName="flex min-h-0 flex-1 flex-col" onRefresh={() => refetchKeys(queryClient, [["group-chat", groupId], ["unread-chat-counts"]])}><GroupChatView groupId={group.id} embedded crewName={displayName} keyboardOpen={chatViewport?.keyboardOpen ?? false} /></PullToRefresh></main>}
      </div>

      <NewSheet open={streakOpen} onOpenChange={setStreakOpen} title="Crew streak" description="Today's crew streak details">
          <div className="flex flex-col items-center py-5 text-center">
            <span className="flex h-16 w-16 items-center justify-center rounded-full" style={{ background: "#FFEDE0" }}><Flame size={30} style={{ color: "#EA580C" }} fill="#EA580C" /></span>
            <div className="mt-3 text-[28px] font-extrabold">{group.groupStreak} {group.groupStreak === 1 ? "day" : "days"}</div>
            <p className="mt-2 text-[15px] leading-[1.5]" style={{ color: MUTED }}>{counts.done} of {counts.due} members are in today. Everyone needs to be in to keep the crew streak.</p>
          </div>
          <NewSheetButton onClick={() => setStreakOpen(false)}>Done</NewSheetButton>
      </NewSheet>
      <NewSheet open={goalOpen} onOpenChange={(o) => { if (!o) { setGoalOpen(false); setGoalAnswered(true); } }} title={`You're in ${displayName}`} subtitle="What's your goal in this crew? Everyone has their own, and your crewmates see it on your row.">
        <div>
          <input aria-label="Your goal" maxLength={JOIN_GOAL_MAX} value={goalText} onChange={(e) => setGoalText(e.target.value)} className="h-[52px] w-full rounded-[16px] border border-[var(--new-handle)] bg-[var(--new-white)] px-3 text-[16px] text-[var(--new-ink)] outline-none focus:border-[var(--new-purple)]" />
          <p className="mt-1 text-right text-[12px]" style={{ color: MUTED }}>{goalText.length}/{JOIN_GOAL_MAX}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {["Build muscle", "Lose fat", "Stay consistent"].map((chip) => (
              <NewSheetChip key={chip} selected={goalText === chip} onClick={() => setGoalText(chip)}>{chip}</NewSheetChip>
            ))}
          </div>
          <NewSheetButton disabled={goalBusy || !goalText.trim()} onClick={() => void answerGoal(goalText.trim())}>Save goal</NewSheetButton>
          <Button variant="ghost" disabled={goalBusy} onClick={() => void answerGoal(null)} className="mt-[10px] h-11 w-full bg-transparent text-[15px] font-bold text-[var(--new-muted)] hover:bg-transparent hover:text-[var(--new-muted)]">Skip for now</Button>
        </div>
      </NewSheet>
      {media && <MediaLightbox src={media.src} kind={media.kind} onClose={() => setMedia(null)} />}
      {!group.isPublic && !goalOpen && !streakOpen && !media && !pact?.done && <NewCrewDiscoveryPrompt key={groupId} groupId={groupId} />}
    </FeedContext.Provider>
  );
}

function NotMemberRedirect({ groupId }: { groupId: string }) {
  const navigate = useNavigate();
  useEffect(() => { void navigate({ to: "/crews/$groupId/preview", params: { groupId }, replace: true }); }, [groupId, navigate]);
  return <div className="fixed inset-0" style={{ background: BG }} aria-label="Loading crew" />;
}

type PublicRow = { member: MemberToday; item: FeedItem | undefined; checkIn: CheckInNode | undefined; createdAt: string };

/** Public crews: who's in today, newest first. No crew streak, no nudges. */
function PublicToday({ group, home, items, onOpenMedia }: { group: GroupToday; home: HomeCrewMember[] | undefined; items: FeedItem[]; onOpenMedia: (media: MediaState) => void }) {
  const [all, setAll] = useState(false);
  const me = group.members.find((m) => m.isYou);
  const meDone = !!me && crewPageStatus(me) === "done";
  const rows: PublicRow[] = group.members.filter((m) => crewPageStatus(m) === "done").map((member) => {
    const today = home?.find((h) => h.userId === member.userId)?.today;
    const item = today ? items.find((i) => i.userId === member.userId && i.localDate === today) : undefined;
    const checkIn = item?.nodes.filter((n): n is CheckInNode => n.kind === "check_in").sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
    return { member, item, checkIn, createdAt: checkIn?.at ?? "1970-01-01T00:00:00Z" };
  });
  const ordered = recentCheckIns(rows, rows.length);
  const faces = ordered.slice(0, 4);
  const extra = ordered.length - faces.length;
  return (
    <>
      <section className="m-4 rounded-[20px] bg-white p-4">
        <h2 className="text-[28px] font-extrabold leading-tight">{rows.length} checked in today</h2>
        {faces.length > 0 && (
          <div className="mt-3 flex items-center">
            <CrewAvatarOverlap members={faces.map((r) => avatarMember(r.member))} size={32} limit={4} />
            {extra > 0 && <span className="-ml-2.5 flex h-8 min-w-8 items-center justify-center rounded-full border-2 border-white px-1.5 text-[13px] font-extrabold" style={{ background: "#EDE4FF", color: "#6D28D9" }}>+{extra}</span>}
          </div>
        )}
        {meDone && <p className="mt-3 text-[15px] leading-[1.45]" style={{ color: MUTED }}>{publicTodayLine(true, me?.streak ?? 0)}</p>}
        {(me?.streak ?? 0) > 0 && (
          <span className="mt-4 inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[14px] font-extrabold" style={{ background: "#FFEDE0", color: "#9A3412" }}>
            <Flame size={16} style={{ color: "#EA580C" }} fill="#EA580C" aria-hidden />
            Your {me?.streak}-day streak
          </span>
        )}
      </section>
      {ordered.length > 0 && (
        <>
          <SectionLabel>RECENTLY CHECKED IN</SectionLabel>
          <section className="mx-4 overflow-hidden rounded-[20px] bg-white">
            {ordered.slice(0, 5).map((row, index) => <PublicRowView key={row.member.userId} row={row} divider={index > 0} onOpenMedia={onOpenMedia} />)}
          </section>
          {ordered.length > 5 && (
            <button type="button" onClick={() => setAll(true)} className="mx-auto mt-2 flex min-h-10 items-center px-4 text-[14px] font-bold" style={{ color: "#6D28D9" }}>See all {ordered.length}</button>
          )}
        </>
      )}
      <NewSheet open={all} onOpenChange={setAll} title={`${ordered.length} checked in today`}>
        <div className="-mx-4 max-h-[70vh] overflow-y-auto">
          {ordered.map((row, index) => <PublicRowView key={row.member.userId} row={row} divider={index > 0} onOpenMedia={(m) => { setAll(false); onOpenMedia(m); }} />)}
        </div>
      </NewSheet>
    </>
  );
}

function PublicRowView({ row, divider, onOpenMedia }: { row: PublicRow; divider: boolean; onOpenMedia: (media: MediaState) => void }) {
  const { member, item, checkIn } = row;
  const video = checkIn?.photoUrl ? isVideoUrl(checkIn.photoUrl) : false;
  return (
    <div className="flex items-center gap-3 px-4 py-3" style={{ borderTop: divider ? "1px solid #F0EDE9" : undefined }}>
      <MemberProfileLink userId={member.userId} isYou={member.isYou} className="shrink-0">
        <span className="sr-only">{member.isYou ? "Your profile" : `${member.firstName}'s profile`}</span>
        <CrewAvatar member={avatarMember(member)} size={44} />
      </MemberProfileLink>
      <div className="min-w-0 flex-1">
        <MemberProfileLink userId={member.userId} isYou={member.isYou} className="block truncate text-[16px] font-extrabold">{member.isYou ? "You" : member.firstName}</MemberProfileLink>
        <div className="mt-0.5 text-[14px] font-bold" style={{ color: GREEN }}>{checkIn ? `In at ${clock(checkIn.at)}` : "In today"}</div>
      </div>
      {!member.isYou && item && checkIn && <CrewCheerButton item={item} />}
      {checkIn?.photoUrl && (
        <button type="button" aria-label={`Open ${member.isYou ? "your" : `${member.firstName}'s`} check-in ${video ? "video" : "photo"}`} onClick={() => onOpenMedia({ src: checkIn.photoUrl!, kind: video ? "video" : "image" })} className="h-11 w-11 shrink-0 overflow-hidden rounded-[12px] bg-neutral-100">
          {video && !checkIn.posterUrl ? <video src={checkIn.photoUrl} className="h-full w-full object-cover" muted playsInline preload="metadata" /> : <img src={checkIn.posterUrl ?? checkIn.photoUrl} alt="" className="h-full w-full object-cover" />}
        </button>
      )}
    </div>
  );
}

function SectionLabel({ children }: { children: string }) {
  return <div className="text-[13px] font-extrabold" style={{ color: MUTED, letterSpacing: "0.6px", padding: "18px 16px 8px" }}>{children}</div>;
}

function WeekCard({ crew }: { crew: HomeCrewMember[] }) {
  const viewerToday = crew.find((member) => member.isYou)?.today ?? crew[0]?.today ?? "";
  const todayIndex = viewerToday ? (new Date(`${viewerToday}T12:00:00Z`).getUTCDay() + 6) % 7 : -1;
  return (
    <section className="mx-4 rounded-[20px] bg-white p-3.5">
      <div className="grid items-center gap-1" style={{ gridTemplateColumns: "minmax(64px, 1fr) repeat(7, 32px)" }}>
        <span />
        {WEEK_LETTERS.map((letter, index) => <span key={`${letter}-${index}`} className="text-center text-[12px] font-bold" style={{ color: index === todayIndex ? "#6D28D9" : MUTED }}>{letter}</span>)}
        {youLast(crew).map((member) => {
          const covers = new Map(member.coverKinds.map((cover) => [cover.date, cover.kind]));
          return (
            <div key={member.userId} className="col-span-8 grid grid-cols-subgrid items-center gap-1 py-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <CrewAvatar member={avatarMember(member)} size={20} />
                <span className="truncate text-[14px] font-bold">{member.isYou ? "You" : member.firstName}</span>
              </div>
              {member.days.map((day) => {
                const state = redesignWeekCell({ date: day.date, state: day.state, today: member.today, coverKind: covers.get(day.date) });
                return <WeekCell key={day.date} state={state} date={day.date} />;
              })}
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-start gap-x-4 gap-y-1.5 text-[12px]" style={{ color: MUTED }}>
        <LegendItem bg="#DCFCE7" icon={<Check size={9} strokeWidth={3} style={{ color: "#15803D" }} />} label="Checked in" />
        <LegendItem bg="#F3EEFF" icon={<Moon size={9} style={{ color: "#A78BFA" }} fill="#A78BFA" />} label="Rest day" />
        <LegendItem bg="#E0F2FE" icon={<Snowflake size={9} style={{ color: "#0284C7" }} />} label="Freeze used" />
      </div>
    </section>
  );
}

function WeekCell({ state, date }: { state: ReturnType<typeof redesignWeekCell>; date: string }) {
  const label = `${date}: ${state === "checked" ? "checked in" : state === "rest" ? "rest day" : state === "freeze" ? "freeze used" : state === "today" ? "not in yet" : "empty"}`;
  const style = state === "checked" ? { background: "#DCFCE7" }
    : state === "rest" ? { background: "#F3EEFF" }
      : state === "freeze" ? { background: "#E0F2FE" }
        : state === "today" ? { border: "2px dashed #A8A29E" }
          : { background: "#F0EDE9" };
  return (
    <span role="img" aria-label={label} className="flex h-8 w-8 items-center justify-center rounded-full" style={style}>
      {state === "checked" && <Check size={17} strokeWidth={3} style={{ color: GREEN }} />}
      {state === "rest" && <Moon size={15} style={{ color: "#A78BFA" }} />}
      {state === "freeze" && <Snowflake size={15} style={{ color: "#0284C7" }} />}
    </span>
  );
}

function MemberRow({ member, home, groupId, items, divider, onOpenMedia }: {
  member: MemberToday;
  home: HomeCrewMember | undefined;
  groupId: string;
  items: FeedItem[];
  divider: boolean;
  onOpenMedia: (media: MediaState) => void;
}) {
  const status = crewPageStatus(member);
  const todayItem = home ? items.find((item) => item.userId === member.userId && item.localDate === home.today) : undefined;
  const checkIn = todayItem?.nodes
    .filter((node): node is CheckInNode => node.kind === "check_in")
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  const done = status === "done";
  const resting = status === "rest";
  const workingOut = status === "working_out";
  const canNudge = crewPageCanNudge(status, member.isYou) && home?.nudgeAllowed !== false;
  const video = checkIn?.photoUrl ? isVideoUrl(checkIn.photoUrl) : false;

  return (
    <div className="flex items-center gap-3 px-4 py-3" style={{ borderTop: divider ? "1px solid #F0EDE9" : undefined }}>
      <MemberProfileLink userId={member.userId} isYou={member.isYou} className="shrink-0">
        <span className="sr-only">{member.isYou ? "Your profile" : `${member.name}'s profile`}</span>
        <CrewAvatar member={avatarMember(member)} size={44} />
      </MemberProfileLink>
      <div className="min-w-0 flex-1">
        <MemberProfileLink userId={member.userId} isYou={member.isYou} className="block truncate text-[16px] font-extrabold">{member.isYou ? "You" : member.name}</MemberProfileLink>
        <div className="mt-0.5 text-[14px] font-bold" style={{ color: done || workingOut ? GREEN : resting ? "#7C5CD6" : member.isYou ? MUTED : "#C2410C" }}>
          {done ? `Checked in${checkIn ? ` at ${clock(checkIn.at)}` : ""}` : resting ? "Resting today" : workingOut ? "Working out now" : "Not in yet"}
        </div>
        {done && <div className="mt-0.5 truncate text-[13px]" style={{ color: MUTED }}>{checkedInSubline(checkIn?.workout?.title, member.streak)}</div>}
        {workingOut && <div className="mt-0.5 text-[13px]" style={{ color: MUTED }}>{elapsedLabel(member.workoutStartedAt) ?? "Started just now"}</div>}
      </div>
      {done && todayItem && checkIn && <CrewCheerButton item={todayItem} />}
      {canNudge && <NudgeButton groupId={groupId} member={member} variant="redesign" initialSent={home?.nudgedToday ?? false} />}
      {done && checkIn?.photoUrl && (
        <button
          type="button"
          aria-label={`Open ${member.isYou ? "your" : `${member.firstName}'s`} check-in ${video ? "video" : "photo"}`}
          onClick={() => onOpenMedia({ src: checkIn.photoUrl!, kind: video ? "video" : "image" })}
          className="h-11 w-11 shrink-0 overflow-hidden rounded-[12px] bg-neutral-100"
        >
          {video && !checkIn.posterUrl ? <video src={checkIn.photoUrl} className="h-full w-full object-cover" muted playsInline preload="metadata" /> : <img src={checkIn.posterUrl ?? checkIn.photoUrl} alt="" className="h-full w-full object-cover" />}
        </button>
      )}
    </div>
  );
}

function CrewCheerButton({ item }: { item: FeedItem }) {
  const cheers = useCheers(item);
  return (
    <button
      type="button"
      onClick={cheers.toggle}
      aria-pressed={!!cheers.myEmoji}
      aria-label={cheers.myEmoji ? "Remove your cheer" : "Cheer this check-in"}
      className="flex h-9 shrink-0 items-center rounded-full px-3 text-[14px] font-bold"
      style={{ background: "#DCFCE7", color: GREEN }}
    >
      {cheers.myEmoji ? `${cheers.myEmoji} Cheered` : "Cheer"}
    </button>
  );
}

function youLast<T extends { isYou: boolean }>(members: T[]): T[] {
  return [...members.filter((member) => !member.isYou), ...members.filter((member) => member.isYou)];
}

function LegendItem({ bg, icon, label }: { bg: string; icon: ReactNode; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full" style={{ background: bg }} aria-hidden>{icon}</span>
      {label}
    </span>
  );
}
