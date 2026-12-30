import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import { Camera, CalendarDays, ChevronDown, ChevronLeft, CircleCheck, Globe, Lock, MoreHorizontal, Plus, Share, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getCrewCover } from '@/lib/crew-cover.functions';
import { crewHeaderActions } from '@/lib/crew-cover';
import type { GroupToday } from '@/lib/group-today.functions';
import type { PactStatus } from '@/lib/pact-cycle.functions';
import { pactLastDay } from '@/lib/pact-cycle';
import { pendingAccessLabel } from '@/lib/public-crew-join-cache';
import type { DiscoveryCrew } from '@/lib/crew-join';
import { CrewAvatarOverlap } from './CrewAvatars';
import { CrewFaceTile } from './CrewFaceTile';
import { NewCrewControls } from './NewCrewControls';
import { useCrewCoverEditor } from './use-crew-cover-editor';

export function NewCrewHeader({ group, groups, tab, name, pact, viewerDone, scrollRef, onBack, onCheckIn, children }: {
  group: GroupToday; groups: GroupToday[]; tab: 'posts' | 'today' | 'chat'; name: string; pact: PactStatus | null; viewerDone: boolean; scrollRef: RefObject<HTMLDivElement | null>; onBack: () => void; onCheckIn: () => void; children: ReactNode;
}) {
  const qc = useQueryClient();
  const cover = useQuery({ queryKey: ['crew-cover', group.id], queryFn: () => getCrewCover({ data: { groupId: group.id } }), staleTime: 30_000 });
  const panel = useRef<HTMLDivElement>(null), expanded = useRef<HTMLDivElement>(null), compactBar = useRef<HTMLDivElement>(null);
  const canManageCover = cover.data?.canManageCover ?? false;
  const editor = useCrewCoverEditor(group.id, canManageCover);
  const [collapsed, setCollapsed] = useState(false), [coverVisible, setCoverVisible] = useState(tab !== 'chat');
  const kind = cover.data?.kind ?? 'group';
  const access = cover.data?.access ?? pendingAccessLabel(group.isPublic);
  // While the cover loads, reuse a cover we already have from Find a crew or the preview.
  const knownCoverUrl = cover.data ? cover.data.coverUrl : knownCrewCover(qc, group.id);
  const AccessIcon = access?.icon === 'globe' ? Globe : access?.icon === 'user-plus' ? UserPlus : Lock;
  const actions = crewHeaderActions(cover.data?.isOwner ?? false, Boolean(cover.data?.coverUrl), kind, canManageCover);
  const chat = tab === 'chat';
  useEffect(() => {
    const root = scrollRef.current;
    const update = () => {
      const top = root?.getBoundingClientRect().top ?? 0;
      setCoverVisible(!chat && (panel.current?.getBoundingClientRect().bottom ?? top) > top);
      setCollapsed(!chat && (expanded.current?.getBoundingClientRect().bottom ?? Infinity) <= top + (compactBar.current?.offsetHeight ?? 0));
    };
    update();
    root?.addEventListener('scroll', update, { passive: true });
    const observer = new ResizeObserver(update);
    if (expanded.current) observer.observe(expanded.current);
    if (compactBar.current) observer.observe(compactBar.current);
    return () => { root?.removeEventListener('scroll', update); observer.disconnect(); };
  }, [chat, scrollRef, group.id]);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let alive = true;
    void import('@capacitor/status-bar').then(({ StatusBar, Style }) => {
      if (alive) void StatusBar.setStyle({ style: coverVisible && !chat ? Style.Dark : Style.Light }).catch(() => {});
    });
    return () => { alive = false; };
  }, [coverVisible, chat]);
  useEffect(() => () => {
    if (Capacitor.isNativePlatform()) void import('@capacitor/status-bar').then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Light })).catch(() => {});
  }, []);
  const end = pact ? new Date(`${pactLastDay(pact.start, pact.duration)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : null;
  return <>
    {editor.controls}
    <NewCrewControls group={group} groups={groups} tab={tab} name={name} coverMenu={{ isOwner: cover.data?.isOwner ?? false, canManageCover, hasCover: Boolean(cover.data?.coverUrl), kind, busy: editor.busy, pick: editor.pick, remove: editor.remove }} render={controls => <>
      {!chat && <div ref={expanded} className="new-crew-expanded">
        <div ref={panel} className="new-crew-cover-panel">
          {knownCoverUrl ? <img className="new-crew-cover-image" src={knownCoverUrl} alt={`${name} cover`} /> : cover.isPending ? <div className="new-crew-cover-image bg-[var(--new-control)]" aria-hidden /> : <div className="new-crew-cover-pattern" aria-hidden>{Array.from({ length: 24 }, (_, i) => <span key={i}>P</span>)}</div>}
          <div className="new-crew-cover-fade" aria-hidden />
          {editor.overlay}
          <div className="new-crew-cover-nav pt-new-top"><Button variant="ghost" size="icon" className="new-crew-cover-circle" aria-label="Back" onClick={onBack}><ChevronLeft size={23} /></Button><Button variant="ghost" size="icon" className="new-crew-cover-circle" aria-label="Crew options" onClick={controls.menu}><MoreHorizontal size={23} /></Button></div>
          {actions.addCover && !editor.busy && <Button variant="ghost" className="new-crew-add-cover" onClick={editor.pick}><Camera size={18} />Add cover</Button>}
        </div>
        <div className="new-crew-header-body">
          <Button variant="ghost" className="new-crew-title" aria-label="Switch crew" onClick={controls.switchCrew}><h1>{name}</h1><ChevronDown size={20} /></Button>
          <div className="new-crew-meta">{kind === 'solo' ? <span><Lock size={15} />Just you</span> : <><span><CrewAvatarOverlap size={18} members={group.members.slice(0, 3).map(m => ({ id: m.userId, name: m.name, avatarUrl: m.avatarUrl, avatarColor: m.avatarColor }))} />{group.memberCount === 1 ? '1 member' : `${group.memberCount} members`}</span><span className="font-semibold text-[var(--new-ink)]"><AccessIcon size={15} />{access?.label ?? 'Invite only'}</span></>}{pact && <span><CalendarDays size={15} />{pact.done ? 'Pact done' : `Ends ${end}`}</span>}</div>
          {cover.data?.about && <p className="new-crew-about">{cover.data.about}</p>}
          <div className={`new-crew-header-actions${kind === 'solo' ? ' new-crew-solo-actions' : ''}`}>
            {viewerDone ? <div className="new-crew-checked"><CircleCheck size={19} /><span>Checked in today</span></div> : <Button className="new-crew-check" onClick={onCheckIn}><Camera size={20} />Check in</Button>}
            {actions.invite && <Button variant="ghost" className="new-crew-invite" onClick={controls.invite}><Plus size={22} />Invite</Button>}
            {actions.share && <Button variant="ghost" size="icon" className="new-crew-share" aria-label="Share crew" onClick={controls.share}><Share size={21} /></Button>}
          </div>
        </div>
      </div>}
      <header className={`new-crew-sticky${chat ? ' new-crew-chat-header' : ''}`} data-compact={chat || collapsed}>
        <div ref={compactBar} className="new-crew-compact pt-new-top" aria-hidden={!chat && !collapsed} inert={!chat && !collapsed}>
          <Button variant="ghost" size="icon" className="new-crew-compact-circle" aria-label="Back" onClick={onBack}><ChevronLeft size={23} /></Button>
          <CrewFaceTile coverUrl={knownCoverUrl} members={group.members} />
          <Button variant="ghost" className="new-crew-compact-title" aria-label="Switch crew" onClick={controls.switchCrew}><span>{name}</span><ChevronDown size={20} /></Button>
          <Button variant="ghost" size="icon" className="new-crew-compact-circle" aria-label="Crew options" onClick={controls.menu}><MoreHorizontal size={23} /></Button>
        </div>
        {children}
      </header>
    </>} />
  </>;
}

function knownCrewCover(qc: ReturnType<typeof useQueryClient>, groupId: string): string | null | undefined {
  const preview = qc.getQueryData<{ crew: DiscoveryCrew | null }>(['crew-preview', groupId])?.crew?.coverUrl;
  if (preview) return preview;
  for (const [, data] of qc.getQueriesData<{ crews: DiscoveryCrew[] }>({ queryKey: ['find-crews'] })) {
    const hit = data?.crews?.find(c => c.id === groupId)?.coverUrl;
    if (hit) return hit;
  }
  return undefined;
}
