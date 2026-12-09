import { useEffect, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Globe, Lock, Plus, UserPlus } from 'lucide-react';
import { PullToRefresh } from '@/components/PullToRefresh';
import { Button } from '@/components/ui/button';
import { refetchKeys } from '@/lib/pull-to-refresh';
import { getGroupsToday, type GroupToday } from '@/lib/group-today.functions';
import { getCrewCover } from '@/lib/crew-cover.functions';
import { usePartnerState } from '@/hooks/use-partner-state';
import { relationForGroup } from '@/lib/group-display';
import { useOpenAtTop } from '@/lib/use-open-at-top';
import { crewsTab, crewRowSubtitle, type CrewsTab } from '@/lib/crews-page';
import { CrewFaceTile } from './CrewFaceTile';
import { NewCrewFindSection } from './NewCrewDiscovery';
import './crews-page.css';

const TAB_KEY = 'pactara:crews-tab';
function CrewRow({ group, name }: { group: GroupToday; name: string }) {
  const { data: cover } = useQuery({ queryKey: ['crew-cover', group.id], queryFn: () => getCrewCover({ data: { groupId: group.id } }), staleTime: 30_000 });
  const access = cover?.access;
  const Icon = access?.icon === 'user-plus' ? UserPlus : group.isPublic || access?.icon === 'globe' ? Globe : Lock;
  const label = access?.label ?? (group.isPublic ? 'Public' : null);
  const subtitle = crewRowSubtitle({ kind: group.kind, accessLabel: label, isPublic: group.isPublic, memberCount: group.memberCount, doneCount: group.doneCount });
  return <Link className="new-crews-row" to="/crews/$groupId" params={{ groupId: group.id }} aria-label={`Open ${name}`}>
    <CrewFaceTile coverUrl={cover?.coverUrl} members={group.members} />
    <span className="min-w-0 flex-1"><strong className="new-crews-name truncate">{name}</strong><span className="new-crews-sub block">
      {subtitle.solo ? 'Just you' : <>{subtitle.access && <><span className="new-crews-access"><Icon size={13} aria-hidden />{subtitle.access}</span> · </>}{subtitle.count}</>}
    </span></span>
    <ChevronRight size={20} className="new-crews-chevron" aria-hidden />
  </Link>;
}
export function NewCrewsScreen({ requestedTab }: { requestedTab?: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const scrollRef = useOpenAtTop<HTMLDivElement>();
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['groups-today'], queryFn: () => getGroupsToday(), staleTime: 30_000 });
  const { data: partnerState } = usePartnerState();
  const [chosen, setChosen] = useState<CrewsTab | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  useEffect(() => {
    try { const saved = sessionStorage.getItem(TAB_KEY); if (saved === 'find' || saved === 'yours') setChosen(saved); } catch { /* memory-only fallback */ }
    setSessionReady(true);
  }, []);
  useEffect(() => {
    if (requestedTab !== 'find' && requestedTab !== 'yours') return;
    setChosen(requestedTab);
    try { sessionStorage.setItem(TAB_KEY, requestedTab); } catch { /* memory-only fallback */ }
  }, [requestedTab]);
  const groups = data?.groups ?? [];
  const tab = crewsTab(chosen, groups.length);
  const choose = (value: CrewsTab) => {
    setChosen(value);
    try { sessionStorage.setItem(TAB_KEY, value); } catch { /* memory-only fallback */ }
    void navigate({ to: '/crews', search: { tab: value }, replace: true, resetScroll: false });
  };
  return <div ref={scrollRef} data-scroll-root className="new-crews-page redesign-step3 fixed inset-0 w-full overflow-y-auto overscroll-none">
    <header className="new-crews-header pt-new-top flex items-center justify-between"><h1 className="flex h-11 items-center text-[26px] font-extrabold">Crews</h1><Button variant="ghost" className="new-crews-new" asChild><Link to="/new-pactara"><Plus size={17} aria-hidden />New crew</Link></Button></header>
    <div className="new-crews-tabs" role="tablist" aria-label="Crews sections">{(['yours', 'find'] as const).map(value => <Button variant="ghost" className="new-crews-tab" key={value} role="tab" id={`crews-tab-${value}`} aria-selected={tab === value} aria-controls={`crews-panel-${value}`} onClick={() => choose(value)}>{value === 'yours' ? 'Your crews' : 'Find a crew'}</Button>)}</div>
    <PullToRefresh scrollRef={scrollRef} onRefresh={() => refetchKeys(queryClient, [['groups-today'], ['find-crews'], ['crew-cover'], ['partner-state']])}>
      {!sessionReady || (isLoading && !data) ? <div className="new-crews-list"><div className="h-[80px] animate-pulse rounded-[20px] bg-[var(--new-white)]" aria-label="Loading crews" /></div> : <div role="tabpanel" id={`crews-panel-${tab}`} aria-labelledby={`crews-tab-${tab}`}>
        {tab === 'find' ? <NewCrewFindSection /> : isError ? <div className="new-crews-empty mt-4"><strong>Couldn't load crews.</strong><Button variant="ghost" className="new-crews-ask mt-3" onClick={() => void refetch()}>Try again</Button></div> : groups.length ? <div className="new-crews-list">{groups.map(group => <CrewRow key={group.id} group={group} name={relationForGroup(group.id, partnerState)?.name ?? group.name} />)}</div> : <div className="new-crews-empty mt-4"><strong>You're not in a crew yet</strong><p>Start one with friends or join with an invite link.</p><Button variant="ghost" className="new-crews-public-join" asChild><Link to="/new-pactara">Start a crew</Link></Button></div>}
      </div>}
    </PullToRefresh>
  </div>;
}
