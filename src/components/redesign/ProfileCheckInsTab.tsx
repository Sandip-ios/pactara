import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Camera, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getProfileCheckIns } from '@/lib/profile-checkins.functions';
import { checkInDatePill, checkInTileText, groupCheckInsByMonth, sharedCrewsNote, type ProfileCheckInItem } from '@/lib/profile-checkins';
import { P51Empty } from './NewProfileParts';

function Tile({ item }: { item: ProfileCheckInItem }) {
  const [failed, setFailed] = useState<string | null>(null);
  const thumb = item.thumbUrl && item.thumbUrl !== failed ? item.thumbUrl : null;
  const date = checkInDatePill(item.localDate);
  return <Link to="/check-ins/$checkInId" params={{ checkInId: item.id }} aria-label={`Check-in, ${date}`} className="pci-tile">
    {thumb ? <img src={thumb} alt="" loading="lazy" onError={() => setFailed(thumb)} /> : <span className="pci-text"><span>{checkInTileText(item)}</span></span>}
    {item.video && <span className="pci-play" aria-hidden><svg width="9" height="10" viewBox="0 0 9 10"><path d="M0 0l9 5-9 5z" fill="#fff" /></svg></span>}
    <span className="pci-date">{date}</span>
  </Link>;
}

export function ProfileCheckInsTab({ target = null, first = '' }: { target?: string | null; first?: string }) {
  const get = useServerFn(getProfileCheckIns);
  const q = useInfiniteQuery({
    queryKey: ['profile-checkins', target ?? 'me'],
    queryFn: ({ pageParam }) => get({ data: { target, before: pageParam } }),
    initialPageParam: null as { at: string; id: string } | null,
    getNextPageParam: last => last.next,
    staleTime: 30_000,
  });
  const sentinel = useRef<HTMLDivElement | null>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage) return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting && !isFetchingNextPage) void fetchNextPage(); }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (q.isError) return <P51Empty title="Couldn't load check-ins" action={<Button variant="ghost" onClick={() => void q.refetch()}>Try again</Button>} />;
  if (!q.data) return <div className="h-40" aria-label="Loading check-ins" aria-busy />;
  const pages = q.data.pages;
  const items = pages.flatMap(p => p.items);
  const head = pages[0];
  if (!items.length) return target
    ? <div className="pci-empty"><span className="ic"><Camera size={26} aria-hidden /></span><h3>No check-ins to show</h3><p>Check-ins appear here when you share a crew with {first}.</p></div>
    : <div className="pci-empty"><span className="ic"><Camera size={26} aria-hidden /></span><h3>Your check-ins show up here</h3><p>Every check-in you post to your crew is saved on your profile.</p><Link to="/check-in" className="pci-btn">Check in</Link></div>;
  const note = target ? sharedCrewsNote(head?.sharedCrews ?? []) : null;
  return <section aria-label="Check-ins">
    {note && <div className="pci-note"><Lock size={16} aria-hidden /><span>{note.lead}<b>{note.names}</b>{note.tail}</span></div>}
    {groupCheckInsByMonth(items, head?.months ?? []).map(s => <div key={s.key}>
      <div className="pci-hd"><h2>{s.label} · {s.count}</h2></div>
      <div className="pci-grid">{s.items.map(i => <Tile key={i.id} item={i} />)}</div>
    </div>)}
    <div ref={sentinel} className="h-px" />
    {isFetchingNextPage && <div className="h-16" aria-label="Loading more check-ins" aria-busy />}
  </section>;
}
