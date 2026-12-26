import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { ProfileTab } from '@/lib/profile-plans';

/**
 * The light parts of a profile screen (header, tab row, loading state), kept
 * apart from NewProfileParts so the app layout can show the profile loading
 * state before the profile's own code has arrived.
 */
export const PROFILE_TABS: { key: ProfileTab; label: string }[] = [
  { key: 'checkins', label: 'Check-ins' }, { key: 'posts', label: 'Posts' }, { key: 'workouts', label: 'Workouts' }, { key: 'meals', label: 'Meals' },
];

export function P51Header({ title, left, right }: { title: ReactNode; left: ReactNode; right: ReactNode }) {
  return <header className="p51-header"><div className="p51-header-row">
    <div>{left}</div><h1>{title}</h1><div>{right}</div>
  </div></header>;
}

export function P51Tabs({ tab, onTab, muted = false }: { tab: ProfileTab; onTab?: (t: ProfileTab) => void; muted?: boolean }) {
  return <div role="tablist" aria-label="Profile" className={`p51-tabs${muted ? ' is-muted' : ''}`}>
    {PROFILE_TABS.map(t => <Button variant="ghost" key={t.key} type="button" role="tab" disabled={!onTab} aria-selected={!muted && tab === t.key} className="p51-tab" onClick={() => onTab?.(t.key)}>{t.label}</Button>)}
  </div>;
}

export function ProfileSkeleton() {
  return <div aria-label="Loading profile" aria-busy>
    <section className="new-profile-identity">
      <div className="new-profile-avatar-row"><span className="p51-bone" style={{ width: 84, height: 84 }} /><div className="p51-counts">{[0, 1, 2].map(i => <div key={i} className="flex flex-col items-center gap-1.5"><span className="p51-bone" style={{ width: 28, height: 18, borderRadius: 6 }} /><span className="p51-bone" style={{ width: 52, height: 10 }} /></div>)}</div></div>
      <div className="flex flex-col gap-2"><span className="p51-bone" style={{ width: 120, height: 14 }} /><span className="p51-bone" style={{ width: 220, height: 12 }} /></div>
      <div className="p51-buttons"><span className="p51-bone flex-1" style={{ height: 44 }} /><span className="p51-bone flex-1" style={{ height: 44 }} /></div>
    </section>
    <P51Tabs tab="checkins" muted />
    <div className="grid grid-cols-3 gap-[2px] pt-[2px]">{Array.from({ length: 6 }, (_, i) => <span key={i} className="aspect-[3/4] bg-[var(--new-header-border)]" />)}</div>
  </div>;
}

/** Your own profile while its code or data is still on the way: the same page frame around the loading state. */
export function OwnProfileSkeleton() {
  return <div data-tab-loading="profile" className="redesign-step3 new-profile-page fixed inset-0 overflow-y-auto overscroll-none pb-[calc(104px+env(safe-area-inset-bottom))]">
    <P51Header title="" left={null} right={null} />
    <ProfileSkeleton />
  </div>;
}
