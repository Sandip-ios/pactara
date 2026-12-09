import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { ChevronLeft, Globe, Plus, Search, X } from 'lucide-react';
import { newToastApi as toast } from './new-toast';
import { getFindCrews, joinPublicCrew, requestCrewJoin } from '@/lib/crew-join.functions';
import type { DiscoveryCrew } from '@/lib/crew-join';
import { getGroupsToday } from '@/lib/group-today.functions';
import { crewEndLabel, crewFrequency, crewIsFull, crewMemberLabel, discoverySections, searchDiscovery, splitCrewName } from '@/lib/crews-page';
import type { RedesignCrewAvatarMember } from './CrewAvatars';
import { CrewFaceTile } from './CrewFaceTile';
import { Button } from '@/components/ui/button';
import { useHideBottomTabs } from '@/hooks/use-hide-bottom-tabs';
import { useOpenAtTop } from '@/lib/use-open-at-top';
import { PullToRefresh } from '@/components/PullToRefresh';
import './crews-page.css';

export const discoveryAvatars = (crew: DiscoveryCrew): RedesignCrewAvatarMember[] =>
  crew.members.map((m, i) => ({ id: `${crew.id}-${i}`, name: m.firstName, avatarUrl: m.avatarUrl, avatarColor: '' }));

function useCrewDiscovery() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const query = useQuery({ queryKey: ['find-crews'], queryFn: () => getFindCrews(), staleTime: 30_000 });
  const ask = useServerFn(requestCrewJoin);
  const joinNow = useServerFn(joinPublicCrew);
  const act = async (crew: DiscoveryCrew) => {
    if (busy) return;
    setBusy(crew.id);
    try {
      if (crew.isPublic) {
        await joinNow({ data: { groupId: crew.id } });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['find-crews'] }),
          queryClient.invalidateQueries({ queryKey: ['crew-join-goal', crew.id] }),
          queryClient.invalidateQueries({ queryKey: ['groups-today'] }),
          queryClient.invalidateQueries({ queryKey: ['home-crew'] }),
          queryClient.invalidateQueries({ queryKey: ['partner-state'] }),
        ]);
        // An inactive list cache must refresh before the crew screen checks membership.
        await queryClient.fetchQuery({ queryKey: ['groups-today'], queryFn: () => getGroupsToday(), staleTime: 0 });
        await navigate({ to: '/crews/$groupId', params: { groupId: crew.id } });
      } else {
        await ask({ data: { groupId: crew.id } });
        toast.success(`Asked to join ${crew.name}.`);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['find-crews'] }),
          queryClient.invalidateQueries({ queryKey: ['crew-join-overview'] }),
        ]);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't join right now. Try again.");
    } finally { setBusy(null); }
  };
  return { ...query, ...discoverySections(query.data?.crews ?? []), busy, act };
}

type Actions = { busy: string | null; act: (crew: DiscoveryCrew) => Promise<void> };
function CrewName({ name, query }: { name: string; query?: string | undefined }) {
  if (!query) return <>{name}</>;
  return <>{splitCrewName(name, query).map((part, index) => part.matched ? <mark className="new-crews-name-match" key={index}>{part.text}</mark> : <span key={index}>{part.text}</span>)}</>;
}
function PublicCrewCard({ crew, compact = false, busy, act, query }: Actions & { crew: DiscoveryCrew; compact?: boolean; query?: string | undefined }) {
  const end = crewEndLabel(crew.lastDay);
  const checks = `${crew.recentCheckIns ?? crew.checkInsThisWeek ?? 0} check-ins this week`;
  return <article className="new-crews-public-card" data-compact={compact}>
    <Link to="/crews/$groupId/preview" params={{ groupId: crew.id }} aria-label={`Preview ${crew.name}`}>
      {crew.coverUrl ? <img className="new-crews-cover" src={crew.coverUrl} alt="" /> : <div className="new-crews-cover-fallback"><CrewFaceTile members={crew.members} /></div>}
    </Link>
    <div className="new-crews-public-copy">
      <Link className="new-crews-public-name" to="/crews/$groupId/preview" params={{ groupId: crew.id }}><CrewName name={crew.name} query={query} /></Link>
      <div className="new-crews-public-meta"><strong><Globe size={13} aria-hidden />Public</strong> · {crewMemberLabel(crew.memberCount)}{!compact && <> · {crewFrequency(crew.daysPerWeek)}{end && <> · Ends {end}</>}</>}</div>
      {compact ? <div className="new-crews-public-meta">{end && <>Ends {end} · </>}<span className="new-crews-checkins">{checks}</span></div> : <div className="new-crews-checkins">{checks}</div>}
      <Button variant="ghost" className="new-crews-public-join" disabled={busy !== null} onClick={() => void act(crew)} aria-label={`Join ${crew.name}`}><Plus size={18} aria-hidden />{busy === crew.id ? 'Joining…' : 'Join'}</Button>
    </div>
  </article>;
}
function PrivateCrewRow({ crew, busy, act, query }: Actions & { crew: DiscoveryCrew; query?: string | undefined }) {
  return <article className="new-crews-private-row">
    <Link className="new-crews-private-preview" to="/crews/$groupId/preview" params={{ groupId: crew.id }} aria-label={`Preview ${crew.name}`}>
      <CrewFaceTile coverUrl={crew.coverUrl} members={crew.members} />
      <span className="new-crews-private-copy"><strong className="new-crews-name"><CrewName name={crew.name} query={query} /></strong><span className="new-crews-sub block">{crewMemberLabel(crew.memberCount)} · {crewFrequency(crew.daysPerWeek)}</span><small className="new-crews-checkins">{crew.recentCheckIns ?? crew.checkInsThisWeek ?? 0} check-ins this week</small></span>
    </Link>
    {crewIsFull(crew) ? <span className="new-crews-full">Full</span> : crew.requested ? <span className="new-crews-full">Requested</span> : <Button variant="ghost" className="new-crews-ask" disabled={busy !== null} onClick={() => void act(crew)} aria-label={`Ask to join ${crew.name}`}>{busy === crew.id ? 'Asking…' : 'Ask to join'}</Button>}
  </article>;
}
function EmptyCrews() {
  return <div className="new-crews-empty"><strong>No other crews to join right now.</strong><p>Start one and invite friends. They join right away.</p></div>;
}
function DiscoveryStatus({ loading, error, retry }: { loading: boolean; error: boolean; retry: () => void }) {
  if (loading) return <div className="mx-4 h-[132px] animate-pulse rounded-[20px] bg-[var(--new-white)]" aria-label="Loading crews" />;
  if (error) return <div className="new-crews-empty"><strong>Couldn't load crews.</strong><Button variant="ghost" className="new-crews-ask mt-3" onClick={retry}>Try again</Button></div>;
  return null;
}
export function NewCrewFindSection() {
  const discovery = useCrewDiscovery();
  const { publicCrews, privateCrews } = discovery;
  const inputRef = useRef<HTMLInputElement>(null);
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(input.trim()), 150);
    return () => window.clearTimeout(timer);
  }, [input]);
  const results = useMemo(() => searchDiscovery([...publicCrews, ...privateCrews], query), [publicCrews, privateCrews, query]);
  const clear = () => {
    setInput('');
    setQuery('');
    inputRef.current?.focus();
  };
  const cancel = () => {
    setInput('');
    setQuery('');
    setFocused(false);
    inputRef.current?.blur();
  };
  return <section className="new-crews-discovery" aria-label="Find a crew">
    <div className="new-crews-search-row">
      <div className="new-crews-search-field">
        <Search size={18} aria-hidden />
        <input ref={inputRef} type="search" enterKeyHint="search" aria-label="Search crews" placeholder="Search crews" value={input} onChange={event => setInput(event.target.value)} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
        {input && <button type="button" className="new-crews-search-clear" aria-label="Clear search" onPointerDown={event => event.preventDefault()} onClick={clear}><X size={14} aria-hidden /></button>}
      </div>
      {(focused || input) && <button type="button" className="new-crews-search-cancel" onPointerDown={event => event.preventDefault()} onClick={cancel}>Cancel</button>}
    </div>
    {discovery.isPending || discovery.isError ? <DiscoveryStatus loading={discovery.isPending} error={discovery.isError} retry={() => void discovery.refetch()} /> : results ? results.count ? <section className="new-crews-section new-crews-search-results">
      <div className="new-crews-section-heading"><h2>{results.countLabel}</h2></div>
      <div className="new-crews-search-result-groups">
        {results.publicCrews.length > 0 && <div className="new-crews-public-list">{results.publicCrews.map(crew => <PublicCrewCard key={crew.id} crew={crew} query={results.query} {...discovery} />)}</div>}
        {results.privateCrews.length > 0 && <div className="new-crews-private-list">{results.privateCrews.map(crew => <PrivateCrewRow key={crew.id} crew={crew} query={results.query} {...discovery} />)}</div>}
      </div>
    </section> : <div className="new-crews-search-empty">
      <div className="new-crews-search-empty-icon"><Search size={22} aria-hidden /></div>
      <h2>No crews match “{results.query}”</h2>
      <p>Try another word, or start your own crew and invite people.</p>
      <Button variant="ghost" className="new-crews-search-new" asChild><Link to="/new-pactara"><Plus size={17} aria-hidden />New crew</Link></Button>
    </div> : <>
      {publicCrews.length > 0 && <section className="new-crews-section">
        <div className="new-crews-section-heading"><h2>PUBLIC CREWS</h2>{discovery.showAllPublic && <Link className="new-crews-see-all" to="/crews/public">See all {publicCrews.length}</Link>}</div>
        <div className="new-crews-public-list">{discovery.publicStack.map(crew => <PublicCrewCard key={crew.id} crew={crew} {...discovery} />)}</div>
      </section>}
      {privateCrews.length > 0 && <section className="new-crews-section">
        <div className="new-crews-section-heading"><h2>PRIVATE CREWS</h2>{privateCrews.length > 5 && <Link className="new-crews-see-all" to="/crews/private">See all {privateCrews.length}</Link>}</div>
        <div className="new-crews-private-list">{privateCrews.slice(0, 5).map(crew => <PrivateCrewRow key={crew.id} crew={crew} {...discovery} />)}</div>
      </section>}
      {!publicCrews.length && !privateCrews.length && <EmptyCrews />}
    </>}
  </section>;
}
export function NewCrewDiscoveryList({ kind }: { kind: 'public' | 'private' }) {
  const discovery = useCrewDiscovery();
  const scrollRef = useOpenAtTop<HTMLDivElement>();
  useHideBottomTabs(true, false);
  const crews = kind === 'public' ? discovery.publicCrews : discovery.privateCrews;
  return <div ref={scrollRef} data-scroll-root className="new-crews-page redesign-step3 new-crews-all fixed inset-0 overflow-y-auto overscroll-none">
    <header className="new-crews-all-header pt-new-top"><Link className="new-crews-back" to="/crews" search={{ tab: 'find' }} aria-label="Back to Find a crew"><ChevronLeft size={22} aria-hidden /></Link><h1>{kind === 'public' ? 'Public crews' : 'Private crews'}</h1><span>{crews.length} crews</span></header>
    <PullToRefresh scrollRef={scrollRef} onRefresh={async () => { await discovery.refetch(); }}>
      <main className="pt-4">
        {kind === 'private' && <p className="new-crews-all-note">The person who runs each crew approves who joins.</p>}
        {discovery.isPending || discovery.isError ? <DiscoveryStatus loading={discovery.isPending} error={discovery.isError} retry={() => void discovery.refetch()} /> : crews.length ? <div className={kind === 'public' ? 'new-crews-public-list' : 'new-crews-private-list'}>{crews.map(crew => kind === 'public' ? <PublicCrewCard key={crew.id} crew={crew} {...discovery} /> : <PrivateCrewRow key={crew.id} crew={crew} {...discovery} />)}</div> : <EmptyCrews />}
      </main>
    </PullToRefresh>
  </div>;
}
