import { useEffect, useRef, useState, type RefObject } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { Capacitor } from '@capacitor/core';
import { Camera, CalendarDays, ChevronDown, ChevronLeft, CircleCheck, Lock, MoreHorizontal, Plus, Share } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { getCrewCover, setCrewCover, removeCrewCover } from '@/lib/crew-cover.functions';
import { resizeCrewCover } from '@/lib/crew-cover';
import { pickFromNativeLibrary } from '@/lib/media-picker';
import type { GroupToday } from '@/lib/group-today.functions';
import type { PactStatus } from '@/lib/pact-cycle.functions';
import { pactLastDay } from '@/lib/pact-cycle';
import { CrewAvatarOverlap } from './CrewAvatars';
import { NewCrewControls } from './NewCrewControls';
import { NewConfirm } from './NewConfirm';
import { newToastApi as toast } from './new-toast';
export function NewCrewHeader({ group, groups, tab, name, pact, viewerDone, reminder, scrollRef, onBack, onCheckIn }: {
  group: GroupToday; groups: GroupToday[]; tab: 'posts' | 'today' | 'chat'; name: string; pact: PactStatus | null; viewerDone: boolean; reminder: string | null; scrollRef: RefObject<HTMLDivElement | null>; onBack: () => void; onCheckIn: () => void;
}) {
  const qc = useQueryClient();
  const cover = useQuery({ queryKey: ['crew-cover', group.id], queryFn: () => getCrewCover({ data: { groupId: group.id } }), staleTime: 30_000 });
  const save = useServerFn(setCrewCover), remove = useServerFn(removeCrewCover);
  const input = useRef<HTMLInputElement>(null), panel = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false), [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let alive = true;
    const apply = async () => { const { StatusBar, Style } = await import('@capacitor/status-bar'); if (alive) await StatusBar.setStyle({ style: (panel.current?.getBoundingClientRect().bottom ?? 0) > 0 ? Style.Dark : Style.Light }); };
    const root = scrollRef.current;
    void apply(); root?.addEventListener('scroll', apply, { passive: true });
    return () => { alive = false; root?.removeEventListener('scroll', apply); void import('@capacitor/status-bar').then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Light })); };
  }, [scrollRef]);
  const refresh = () => Promise.all(['crew-cover', 'find-crews', 'signup-crews', 'crew-join-overview', 'crew-preview'].map(key => qc.invalidateQueries({ queryKey: [key] })));
  const upload = async (file: Blob) => {
    if (busy || !cover.data?.isOwner) return;
    setBusy(true);
    try { const jpeg = await resizeCrewCover(file); const data = new FormData(); data.set('groupId', group.id); data.set('file', jpeg, 'cover.jpg'); await save({ data }); await refresh(); toast.success('Crew cover updated'); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't update the cover. Try again."); }
    finally { setBusy(false); }
  };
  const pick = async () => { if (busy) return; try { const files = await pickFromNativeLibrary(1); if (files === null) input.current?.click(); else if (files[0]) await upload(files[0].blob); } catch { toast.error("Couldn't open your photos. Try again."); } };
  const end = pact ? new Date(`${pactLastDay(pact.start, pact.duration)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : null;
  return <>
    <input ref={input} type="file" accept="image/*" className="hidden" onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file) void upload(file); }} />
    <NewCrewControls group={group} groups={groups} tab={tab} name={name} coverMenu={{ isOwner: cover.data?.isOwner ?? false, hasCover: Boolean(cover.data?.coverUrl), busy, pick: () => void pick(), remove: () => { setError(null); setConfirm(true); } }} render={actions => <>
      <div ref={panel} className="new-crew-cover-panel">
        {cover.data?.coverUrl ? <img className="new-crew-cover-image" src={cover.data.coverUrl} alt={`${name} cover`} /> : <div className="new-crew-cover-pattern" aria-hidden>{Array.from({ length: 24 }, (_, i) => <span key={i}>P</span>)}</div>}
        <div className="new-crew-cover-nav pt-new-top"><Button variant="ghost" size="icon" className="new-crew-cover-circle" aria-label="Back" onClick={onBack}><ChevronLeft size={23} /></Button><Button variant="ghost" size="icon" className="new-crew-cover-circle" aria-label="Crew options" onClick={actions.menu}><MoreHorizontal size={23} /></Button></div>
        {!cover.data?.coverUrl && cover.data?.isOwner && <Button variant="ghost" className="new-crew-add-cover" onClick={() => void pick()} disabled={busy}><Camera size={18} />{busy ? 'Uploading…' : 'Add cover'}</Button>}
      </div>
      <div className="new-crew-header-body">
        <Button variant="ghost" className="new-crew-title" aria-label="Switch crew" onClick={actions.switchCrew}><h1>{name}</h1><ChevronDown size={20} /></Button>
        <div className="new-crew-meta"><span><CrewAvatarOverlap size={18} members={group.members.slice(0, 3).map(m => ({ id: m.userId, name: m.name, avatarUrl: m.avatarUrl, avatarColor: m.avatarColor }))} />{group.memberCount} members</span><span><Lock size={15} />Private</span>{pact && <span><CalendarDays size={15} />{pact.done ? 'Pact done' : `Ends ${end}`}</span>}</div>
        {cover.data?.about && <p className="new-crew-about">{cover.data.about}</p>}
        <div className="new-crew-header-actions">
          {viewerDone ? <div className="new-crew-checked"><CircleCheck size={19} /><span>Checked in today</span></div> : <Button className="new-crew-check" onClick={onCheckIn}><Camera size={20} />Check in</Button>}
          <Button variant="ghost" className="new-crew-invite" onClick={actions.invite}><Plus size={22} />Invite</Button>
          <Button variant="ghost" size="icon" className="new-crew-share" aria-label="Share crew" onClick={actions.share}><Share size={21} /></Button>
        </div>
        {!viewerDone && reminder && <p className="new-crew-reminder">You said you'd be in by {reminder}</p>}
      </div>
    </>} />
    <NewConfirm open={confirm} onOpenChange={setConfirm} title="Remove crew cover?" subtitle="Your crew will use the purple cover instead." action="Remove cover" busy={busy} error={error} onConfirm={async () => { setBusy(true); try { await remove({ data: { groupId: group.id } }); await refresh(); setConfirm(false); toast.success('Crew cover removed'); } catch { setError("Couldn't remove the cover. Try again."); } finally { setBusy(false); } }} />
  </>;
}
