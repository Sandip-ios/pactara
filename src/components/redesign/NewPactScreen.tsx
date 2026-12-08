import { useEffect, useRef, useState, type RefObject, type PointerEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Capacitor } from '@capacitor/core';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ConfettiBurst from '@/components/ConfettiBurst';
import type { getPact } from '@/lib/pact.functions';
import { getCrewCover } from '@/lib/crew-cover.functions';
import { crewRuleLabel } from '@/lib/streak-rules';
import { pactLastDay } from '@/lib/pact-cycle';
import { hapticLight, hapticMedium } from '@/lib/native';
import { shouldCompletePactSwipe } from '@/lib/pact-swipe';
import { useOpenAtTop } from '@/lib/use-open-at-top';
import { CrewFaceTile } from './CrewFaceTile';
import { NewAvatarFallback } from './NewAvatarFallback';
import { newToastApi } from './new-toast';

type PactData = Awaited<ReturnType<typeof getPact>>;
type Member = PactData['members'][number];

export function NewPactScreen({ data, loading, signed, signing, error, lines, name, onSign, onEnter, actionRef }: {
  data: PactData | undefined; loading: boolean; signed: boolean; signing: boolean; error: string | null;
  lines: string[]; name: string; onSign: () => Promise<boolean>; onEnter: () => void; actionRef: RefObject<HTMLDivElement | null>;
}) {
  const scrollRef = useOpenAtTop();
  const complete = signed || Boolean(data?.hasSigned);
  const cover = useQuery({ queryKey: ['crew-cover', data?.groupId], queryFn: () => data ? getCrewCover({ data: { groupId: data.groupId } }) : null, enabled: Boolean(data), staleTime: 30_000 });
  useEffect(() => { if (error) newToastApi.error(error); }, [error]);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let alive = true;
    void import('@capacitor/status-bar').then(({ StatusBar, Style }) => {
      if (alive) void StatusBar.setStyle({ style: complete ? Style.Dark : Style.Light }).catch(() => undefined);
    }).catch(() => undefined);
    return () => {
      alive = false;
      void import('@capacitor/status-bar').then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Light })).catch(() => undefined);
    };
  }, [complete]);
  const members = (data?.members ?? []).map(m => complete && m.isMe ? { ...m, signed: true } : m);
  const signedMembers = members.filter(m => m.signed);
  const total = data?.memberCount ?? 0;
  const count = signedMembers.length;
  const everyone = total > 0 && count >= total;
  const waiting = members.filter(m => !m.signed);
  const end = data?.startDate ? new Date(`${pactLastDay(data.startDate, data.durationDays)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : null;
  return <div className={`redesign-step3 new-pact-screen${complete ? ' is-made' : ''}`}>
    {complete && everyone && <ConfettiBurst durationMs={2600} />}
    <div ref={scrollRef} data-scroll-root className={`new-pact-scroll pt-new-top${complete ? ' made-content' : ''}`}>
      {complete ? <>
        <div className="new-pact-check"><Check size={32} strokeWidth={3.2} /></div>
        <p className="new-pact-eyebrow">{name}</p>
        <h1>{everyone ? "Everyone's in." : <>Pact made.<br />You're in.</>}</h1>
        <p className="new-pact-made-copy">{count} of {total} have made the pact.{total > 1 ? " Your crew just got a heads up that you're in." : ''}</p>
        <div className="new-pact-made-members"><SignedAvatars members={signedMembers} />{waiting.length > 0 && <span>{waiting.length === 1 ? `Waiting on ${waiting[0]?.name.split(' ')[0] ?? 'a member'}` : `Waiting on ${waiting.length} people`}</span>}</div>
      </> : <>
        <p className="new-pact-eyebrow">BEFORE YOU START</p>
        <h1>Make the pact</h1>
        <p className="new-pact-lead">{data?.isPartner ? 'Make a promise to yourself and your accountability partner.' : `You're in ${name}. Make a promise to yourself and the people counting on you.`}</p>
        <section className="new-pact-card" aria-label="Your crew pact" aria-busy={loading}>
          <div className="new-pact-crew"><CrewFaceTile coverUrl={cover.data?.coverUrl} members={members} /><div><strong>{name}</strong><p>{total} {total === 1 ? 'member' : 'members'} · {crewRuleLabel({ frequency: data?.frequency ?? 'daily', days_per_week: data?.daysPerWeek ?? 7 })}{end ? ` · Ends ${end}` : ''}</p></div></div>
          <div className="new-pact-lines"><p>THE PACT</p><ul>{lines.map(line => <li key={line}><span><Check size={14} strokeWidth={3.2} /></span>{line}</li>)}</ul></div>
        </section>
        {total > 1 && <div className="new-pact-signed"><SignedAvatars members={signedMembers} /><span><strong>{count} of {total}</strong> have made the pact</span></div>}
      </>}
    </div>
    <footer className="new-pact-footer"><div ref={actionRef}>{complete ? <Button className="new-pact-enter" onClick={onEnter}>Enter the crew</Button> : <PactSwipe member={members.find(m => m.isMe)} disabled={loading || !data} signing={signing} onSign={onSign} />}</div></footer>
  </div>;
}

function SignedAvatars({ members }: { members: Member[] }) {
  if (!members.length) return null;
  return <span className="new-pact-avatars">{members.slice(0, 4).map(m => <span key={m.id} className="new-pact-avatar">{m.avatarUrl ? <img src={m.avatarUrl} alt={m.name} /> : <NewAvatarFallback />}</span>)}</span>;
}

function PactSwipe({ member, disabled, signing, onSign }: { member: Member | undefined; disabled: boolean; signing: boolean; onSign: () => Promise<boolean> }) {
  const track = useRef<HTMLButtonElement>(null), thumb = useRef<HTMLSpanElement>(null), fill = useRef<HTMLSpanElement>(null), label = useRef<HTMLSpanElement>(null);
  const drag = useRef<{ id: number; start: number; x: number; lastX: number; time: number; velocity: number; half: boolean } | null>(null);
  const raf = useRef<number | null>(null), locked = useRef(false), timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [busy, setBusy] = useState(false);
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const travel = () => Math.max(0, (track.current?.clientWidth ?? 64) - 64);
  const paint = (x: number, transition = '') => {
    const max = travel();
    if (thumb.current) { thumb.current.style.transition = transition; thumb.current.style.transform = `translate3d(${x}px,0,0)`; }
    if (fill.current) { fill.current.style.transition = transition ? `width ${transition.split(' ').slice(1).join(' ')}` : ''; fill.current.style.width = `${x + 60}px`; }
    if (label.current) label.current.style.opacity = String(max > 0 ? 1 - x / max : 1);
  };
  const cancelFrame = () => { if (raf.current !== null) cancelAnimationFrame(raf.current); raf.current = null; };
  const reset = () => { cancelFrame(); paint(0, reduced() ? '' : 'transform 260ms cubic-bezier(0.22,1,0.36,1)'); };
  useEffect(() => () => { if (raf.current !== null) cancelAnimationFrame(raf.current); if (timer.current !== null) clearTimeout(timer.current); }, []);
  const commit = async () => {
    if (locked.current || disabled || signing) return;
    locked.current = true; setBusy(true); cancelFrame();
    paint(travel(), reduced() ? '' : 'transform 200ms ease-out');
    void hapticMedium();
    if (!reduced()) await new Promise<void>(resolve => { timer.current = setTimeout(resolve, 200); });
    const ok = await onSign();
    if (!ok) { reset(); locked.current = false; setBusy(false); }
  };
  const down = (e: PointerEvent<HTMLSpanElement>) => {
    if (disabled || signing || locked.current || !e.isPrimary || e.button !== 0) return;
    e.preventDefault(); cancelFrame(); e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: e.pointerId, start: e.clientX, x: 0, lastX: e.clientX, time: e.timeStamp, velocity: 0, half: false };
    paint(0);
  };
  const move = (e: PointerEvent<HTMLSpanElement>) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    e.preventDefault();
    const elapsed = e.timeStamp - d.time;
    if (elapsed > 0) d.velocity = (e.clientX - d.lastX) / elapsed;
    d.lastX = e.clientX; d.time = e.timeStamp;
    d.x = Math.max(0, Math.min(travel(), e.clientX - d.start));
    if (!d.half && travel() > 0 && d.x / travel() >= 0.5) { d.half = true; void hapticLight(); }
    if (raf.current === null) raf.current = requestAnimationFrame(() => { raf.current = null; paint(d.x); });
  };
  const release = (e: PointerEvent<HTMLSpanElement>, cancelled = false) => {
    const d = drag.current; if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    const velocity = e.timeStamp - d.time > 100 ? 0 : d.velocity;
    if (!cancelled && shouldCompletePactSwipe(d.x, travel(), velocity)) void commit(); else reset();
  };
  return <Button ref={track} type="button" variant="ghost" aria-label="Make the pact" aria-busy={busy || signing} disabled={disabled || busy || signing} className="new-pact-swipe" onClick={e => { if (e.detail === 0) void commit(); }}>
    <span ref={fill} className="new-pact-fill" aria-hidden />
    <span ref={label} className="new-pact-swipe-label" aria-hidden>Swipe to make the pact</span>
    {(busy || signing) && <span className="new-pact-busy" role="status">Making the pact…</span>}
    <span ref={thumb} className="new-pact-thumb" aria-hidden onPointerDown={down} onPointerMove={move} onPointerUp={e => release(e)} onPointerCancel={e => release(e, true)} onLostPointerCapture={e => release(e, true)}><span>{member?.avatarUrl ? <img src={member.avatarUrl} alt="" draggable={false} /> : (member?.name ?? 'You').slice(0, 1).toUpperCase()}</span></span>
  </Button>;
}
