import { useBack } from "@/lib/use-back";
import { useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Camera, ChevronLeft, Copy, Flag, Globe, Image, Lock, MoreHorizontal, Plus, Share } from "lucide-react";
import { newToastApi as toast } from "./new-toast";
import { cancelCrewJoinRequest, getCrewPreview, joinPublicCrew, reportCrew, requestCrewJoin } from "@/lib/crew-join.functions";
import { joinInstantLine } from "@/lib/public-crew";
import { usePublicCrewJoined } from "./use-public-crew-joined";
import { shareLink } from "@/lib/share-link";
import type { DiscoveryCrew } from "@/lib/crew-join";
import { reportConfirmation } from "@/lib/safety-rules";
import { NewReportSheet } from "./NewReportSheet";
import { Button } from "@/components/ui/button";
import { CrewAvatarOverlap } from "./CrewAvatars";
import { NewSheet, NewSheetChevron, NewSheetRow } from "./NewSheet";
import { crewHeaderActions } from "@/lib/crew-cover";
import { useCrewCoverEditor } from "./use-crew-cover-editor";
import { discoveryAvatars } from "./NewCrewDiscovery";
import { useOpenAtTop } from "@/lib/use-open-at-top";
import { useStatusBarScrollToTop } from "@/lib/status-bar-scroll";
import { useHideBottomTabs } from "@/hooks/use-hide-bottom-tabs";

export function NewCrewPreview({ groupId }: { groupId: string }) {
  useHideBottomTabs(true, false);
  const navigate = useNavigate();
  const back = useBack({ to: "/crews" });
  const scrollRef = useOpenAtTop<HTMLDivElement>();
  useStatusBarScrollToTop();
  const queryClient = useQueryClient();
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [reporting, setReporting] = useState(false);
  const sendReport = useServerFn(reportCrew);
  const { data, isLoading, error } = useQuery({
    queryKey: ["crew-preview", groupId],
    queryFn: () => getCrewPreview({ data: { groupId } }),
    staleTime: 15_000,
  });
  const ask = useServerFn(requestCrewJoin);
  const cancel = useServerFn(cancelCrewJoinRequest);
  const crew = data?.crew ?? null;
  const canManageCover = data?.canManageCover ?? false;
  const editor = useCrewCoverEditor(groupId, canManageCover);
  const coverActions = crewHeaderActions(false, Boolean(crew?.coverUrl), "group", canManageCover);
  const full = crew && crew.limit !== null ? crew.memberCount >= crew.limit : false;
  const joinNow = useServerFn(joinPublicCrew);
  const joined = usePublicCrewJoined();
  const link = typeof window === "undefined" ? "" : `${window.location.origin}/crews/${groupId}/preview`;

  const refresh = async () => {
    await queryClient.invalidateQueries({ queryKey: ["crew-preview", groupId] });
    await queryClient.invalidateQueries({ queryKey: ["find-crews"] });
    await queryClient.invalidateQueries({ queryKey: ["crew-join-overview"] });
  };

  const join = async () => {
    if (!crew) return;
    setBusy(true);
    try {
      await ask({ data: { groupId: crew.id } });
      toast.success(`Asked to join ${crew.name}.`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't ask right now. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const joinPublic = async () => {
    if (!crew) return;
    setBusy(true);
    try {
      await joinNow({ data: { groupId: crew.id } });
      await joined(crew);
      await navigate({ to: "/crews/$groupId", params: { groupId: crew.id }, replace: true });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't join right now. Try again.");
      setBusy(false);
    }
  };

  const drop = async () => {
    if (!crew?.requestId) return;
    setBusy(true);
    try {
      await cancel({ data: { requestId: crew.requestId } });
      toast.success(`Request withdrawn from ${crew.name}.`);
      await refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't withdraw your request. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="redesign-step3 fixed inset-0 bg-[var(--new-bg)] text-[var(--new-ink)]">
      <div ref={scrollRef} data-scroll-root className="h-full overflow-y-auto pb-[calc(24px+env(safe-area-inset-bottom))]">
        {crew?.isPublic ? (
          <PublicCrewNotJoined crew={crew} busy={busy} coverOverlay={editor.overlay} onAddCover={coverActions.addCover && !editor.busy ? editor.pick : undefined} onBack={back} onMenu={() => { setCopied(false); setMenu(true); }} onJoin={() => void joinPublic()} onShare={() => { void shareLink({ title: crew.name, text: `Join ${crew.name} on Pactara`, url: link }).then((result) => { if (result === "copied") toast.success("Crew link copied"); if (result === "failed") toast.error("Could not share the crew link"); }); }} />
        ) : <>
        <header className="flex items-center justify-between bg-[var(--new-white)] px-4 pb-3 pt-new-top">
          <Button variant="ghost" size="icon" aria-label="Back" className="h-11 w-11 rounded-full bg-[var(--new-control)]" onClick={back}>
            <ChevronLeft className="!size-[22px]" />
          </Button>
          <Button variant="ghost" size="icon" aria-label="Crew options" className="h-11 w-11 rounded-full bg-[var(--new-control)]" onClick={() => { setCopied(false); setMenu(true); }}>
            <MoreHorizontal className="!size-[22px]" />
          </Button>
        </header>
        {isLoading && !data ? (
          <div className="mx-4 mt-4 h-40 animate-pulse rounded-[20px] bg-[var(--new-white)]" aria-label="Loading crew" />
        ) : !crew ? (
          <div className="m-4 rounded-[20px] bg-[var(--new-white)] p-6 text-center text-[16px] font-bold">
            {error ? "This crew is no longer available." : "This crew is no longer available."}
          </div>
        ) : (
          <main>
            <section className="bg-[var(--new-white)] px-4 pt-2 pb-4">
              <h1 className="text-[28px] font-extrabold leading-tight">{crew.name}</h1>
              <p className="mt-1 flex items-start gap-1.5 text-[13px] text-[var(--new-muted)]">
                <Lock size={13} className="mt-0.5 shrink-0" aria-hidden />
                <span>Private crew · {crew.memberCount} of {crew.limit} spots · started by {crew.ownerFirstName}</span>
              </p>
              {crew.about ? <p className="mt-3 text-[15px] leading-[1.5]">{crew.about}</p> : null}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <span className="flex h-7 items-center rounded-full bg-[var(--new-control)] px-2.5 text-[13px] font-bold">{crew.daysPerWeek} days a week</span>
                <span className="flex h-7 items-center rounded-full bg-[var(--new-control)] px-2.5 text-[13px] font-bold">
                  {crew.crewStreak > 0 ? `${crew.crewStreak}-day crew streak` : "Crew streak starts today"}
                </span>
              </div>
            </section>
            <section className="mx-4 mt-4 rounded-[20px] bg-[var(--new-white)] p-4">
              <h2 className="text-[16px] font-extrabold">Members</h2>
              {crew.members.map((m, i) => (
                <div key={`${crew.id}-${i}`} className="flex items-center gap-3 border-b border-[var(--new-divider)] py-3 last:border-b-0 last:pb-0">
                  <CrewAvatarOverlap members={discoveryAvatars({ ...crew, members: [m] })} size={40} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[16px] font-bold">{m.firstName}</p>
                    {m.isOwner ? <p className="mt-0.5 text-[13px] text-[var(--new-muted)]">Started the crew</p> : null}
                  </div>
                </div>
              ))}
            </section>
            <section className="mx-4 mt-3 rounded-[20px] bg-[var(--new-white)] p-5 text-center">
              <span className="mx-auto flex h-[52px] w-[52px] items-center justify-center rounded-full border border-[var(--new-handle)] text-[var(--new-muted)]">
                <Lock size={22} aria-hidden />
              </span>
              <p className="mt-3 text-[17px] font-extrabold">Only members see inside</p>
              <p className="mt-1 text-[14px] leading-[1.45] text-[var(--new-muted)]">Check-ins, posts and chat are just for the crew.</p>
            </section>
            <div className="mt-3 px-4">
              {crew.requested ? (
                <>
                  <Button variant="ghost" disabled className="h-[52px] w-full rounded-[26px] bg-[var(--new-disabled-bg)] text-[17px] font-bold text-[var(--new-disabled-text)] disabled:opacity-100">Requested</Button>
                  <Button variant="ghost" disabled={busy} onClick={() => void drop()} className="mt-2 h-11 w-full bg-transparent text-[15px] font-bold text-[var(--new-purple-text)] hover:bg-transparent hover:text-[var(--new-purple-text)]">Cancel request</Button>
                </>
              ) : full ? (
                <Button variant="ghost" disabled className="h-[52px] w-full rounded-[26px] bg-[var(--new-disabled-bg)] text-[17px] font-bold text-[var(--new-disabled-text)] disabled:opacity-100">Crew is full</Button>
              ) : (
                <Button variant="ghost" disabled={busy} onClick={() => void join()} className="h-[52px] w-full rounded-[26px] bg-[var(--new-purple)] text-[17px] font-bold text-[var(--new-white)] hover:bg-[var(--new-purple)] hover:text-[var(--new-white)] disabled:opacity-60">{busy ? "Asking…" : "Ask to join"}</Button>
              )}
              <p className="mt-2 px-2 text-center text-[13px] leading-[1.45] text-[var(--new-muted)]">
                {full && !crew.requested ? `${crew.ownerFirstName} runs this crew. When a spot opens, it shows up here again.` : `${crew.ownerFirstName} runs this crew and approves requests. You'll get a notification.`}
              </p>
            </div>
          </main>
        )}
        </>}
      </div>

      <NewSheet open={menu} onOpenChange={setMenu} title={crew?.name ?? "Crew"} subtitle="You're not in this crew yet.">
        <div>
          {(coverActions.addCover || coverActions.changeCover) && <NewSheetRow simple title={coverActions.changeCover ? "Change cover" : "Add cover"} leading={<Camera size={22} />} trailing={<NewSheetChevron />} disabled={editor.busy} onClick={() => { setMenu(false); editor.pick(); }} />}
          {coverActions.removeCover && <NewSheetRow simple title="Remove cover" leading={<Image size={22} />} disabled={editor.busy} onClick={() => { setMenu(false); editor.remove(); }} />}
          <NewSheetRow
            simple
            title={copied ? "Copied!" : "Copy crew link"}
            leading={<Copy size={22} />}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              } catch {
                toast.error("Couldn't copy. Use the link in your browser bar.");
              }
            }}
          />
          <NewSheetRow simple title="Report this crew" leading={<Flag size={22} />} onClick={() => { setMenu(false); setTimeout(() => setReporting(true), 350); }} />
        </div>
      </NewSheet>
      {editor.controls}
      <NewReportSheet
        open={reporting}
        onOpenChange={setReporting}
        title="Report this crew"
        subtitle="What's going on? The crew won't know who reported it."
        onSend={async ({ reason, details }) => {
          try {
            await sendReport({ data: { groupId, reason, details } });
            setReporting(false);
            toast.success(reportConfirmation());
          } catch {
            toast.error("Could not send report. Please try again.");
          }
        }}
      />
    </div>
  );
}

/** Not-joined view of a public crew: same header members see, no tabs, nothing private loaded. */
function PublicCrewNotJoined({ crew, busy, coverOverlay, onAddCover, onBack, onMenu, onJoin, onShare }: { crew: DiscoveryCrew; busy: boolean; coverOverlay: ReactNode; onAddCover: (() => void) | undefined; onBack: () => void; onMenu: () => void; onJoin: () => void; onShare: () => void }) {
  return (
    <main>
      <div className="new-crew-cover-panel">
        {crew.coverUrl ? <img className="new-crew-cover-image" src={crew.coverUrl} alt={`${crew.name} cover`} /> : <div className="new-crew-cover-pattern" aria-hidden>{Array.from({ length: 24 }, (_, i) => <span key={i}>P</span>)}</div>}
        <div className="new-crew-cover-fade" aria-hidden />
        <div className="new-crew-cover-nav pt-new-top">
          <Button variant="ghost" size="icon" className="new-crew-cover-circle" aria-label="Back" onClick={onBack}><ChevronLeft size={23} /></Button>
          <Button variant="ghost" size="icon" className="new-crew-cover-circle" aria-label="Crew options" onClick={onMenu}><MoreHorizontal size={23} /></Button>
        </div>
        {coverOverlay}
        {onAddCover && <Button variant="ghost" className="new-crew-add-cover" onClick={onAddCover}><Camera size={18} />Add cover</Button>}
      </div>
      <div className="new-crew-header-body">
        <h1 className="text-[28px] font-extrabold leading-tight">{crew.name}</h1>
        <div className="new-crew-meta">
          <span><CrewAvatarOverlap size={18} members={discoveryAvatars({ ...crew, members: crew.members.slice(0, 3) })} />{crew.memberCount === 1 ? "1 member" : `${crew.memberCount} members`}</span>
          <span className="font-semibold text-[var(--new-ink)]"><Globe size={15} />Public</span>
        </div>
        {crew.about ? <p className="new-crew-about">{crew.about}</p> : null}
        <div className="new-crew-header-actions new-crew-join-actions">
          <Button className="new-crew-check" disabled={busy} onClick={onJoin}><Plus size={20} />{busy ? "Joining…" : "Join crew"}</Button>
          <Button variant="ghost" size="icon" className="new-crew-share" aria-label="Share crew" onClick={onShare}><Share size={21} /></Button>
        </div>
      </div>
      <section className="mx-4 mt-4 rounded-[20px] bg-white p-5">
        <h2 className="text-[20px] font-extrabold">Join to see posts and chat</h2>
        <p className="mt-1.5 text-[15px] leading-[1.45] text-[var(--new-muted)]">{joinInstantLine(crew.memberCount)}</p>
      </section>
      <div className="pointer-events-none mx-4 mt-6 select-none blur-[10px]" aria-hidden inert>
        <div className="h-5 w-2/3 rounded-full bg-[#E7E3DE]" />
        <div className="mt-4 rounded-[20px] bg-white p-4">
          <div className="flex items-center gap-3"><span className="h-11 w-11 rounded-full bg-[#D6D3D1]" /><span className="h-4 w-1/3 rounded-full bg-[#E7E3DE]" /></div>
          <div className="mt-4 h-3 w-5/6 rounded-full bg-[#EFEAE4]" />
          <div className="mt-2 h-3 w-1/2 rounded-full bg-[#EFEAE4]" />
        </div>
        <div className="mt-3 h-40 rounded-[20px] bg-[#A8A29E]" />
      </div>
    </main>
  );
}
