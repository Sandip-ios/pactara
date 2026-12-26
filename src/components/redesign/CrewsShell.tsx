import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { crewsTab, type CrewsTab } from '@/lib/crews-page';
import './crews-page.css';

/**
 * The light frame of the Crews tab (header, section tabs, loading row), kept
 * apart from NewCrewsScreen so the app layout can show the Crews loading state
 * before the screen's own code has arrived.
 */
export const CREWS_TAB_KEY = 'pactara:crews-tab';

export function CrewsHeader() {
  return <header className="new-crews-header pt-new-top flex items-center justify-between"><h1 className="flex h-11 items-center text-[26px] font-extrabold">Crews</h1><Button variant="ghost" className="new-crews-new" asChild><Link to="/new-pactara"><Plus size={17} aria-hidden />New crew</Link></Button></header>;
}

export function CrewsTabs({ tab, onChoose }: { tab: CrewsTab; onChoose?: (value: CrewsTab) => void }) {
  return <div className="new-crews-tabs" role="tablist" aria-label="Crews sections">{(['yours', 'find'] as const).map(value => <Button variant="ghost" className="new-crews-tab" key={value} role="tab" id={`crews-tab-${value}`} aria-selected={tab === value} aria-controls={`crews-panel-${value}`} onClick={() => onChoose?.(value)}>{value === 'yours' ? 'Your crews' : 'Find a crew'}</Button>)}</div>;
}

export function CrewsLoading() {
  return <div className="new-crews-list"><div className="h-[80px] animate-pulse rounded-[20px] bg-[var(--new-white)]" aria-label="Loading crews" /></div>;
}

/** The Crews tab while its code is still on the way: same frame, same loading row. */
export function CrewsScreenSkeleton() {
  const queryClient = useQueryClient();
  let saved: string | null = null;
  try { saved = sessionStorage.getItem(CREWS_TAB_KEY); } catch { /* memory-only fallback */ }
  // Home already holds the crew list, so the section the screen will open on is known.
  const known = queryClient.getQueryData<{ groups: unknown[] }>(['groups-today']);
  return <div data-tab-loading="crews" aria-busy className="new-crews-page redesign-step3 fixed inset-0 w-full overflow-y-auto overscroll-none">
    <CrewsHeader />
    <CrewsTabs tab={crewsTab(saved, known?.groups.length ?? 1)} />
    <CrewsLoading />
  </div>;
}
