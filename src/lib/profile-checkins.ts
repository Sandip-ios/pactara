/** Profile Check-ins tab: pure grouping and wording rules. */
export type ProfileCheckInItem = { id: string; groupId: string; photoUrl: string | null; thumbUrl: string | null; video: boolean; note: string | null; activity: string | null; createdAt: string; localDate: string };
export type ProfileCheckInMonth = { month: string; count: number };
export type ProfileCheckInPage = { items: ProfileCheckInItem[]; months: ProfileCheckInMonth[]; sharedCrews: { id: string; name: string }[]; hasMore: boolean; next: { at: string; id: string } | null };

const MONTHS = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-24" → "Nov 24" (the member's local check-in date). */
export function checkInDatePill(localDate: string): string {
  const [, m, d] = localDate.split('-');
  return `${SHORT[Number(m) - 1] ?? ''} ${Number(d)}`;
}

/** Newest first, one section per month; the count is all visible check-ins that month, not just loaded ones. */
export function groupCheckInsByMonth(items: readonly ProfileCheckInItem[], months: readonly ProfileCheckInMonth[]) {
  const counts = new Map(months.map(m => [m.month, m.count]));
  const out: { key: string; label: string; count: number; items: ProfileCheckInItem[] }[] = [];
  for (const item of items) {
    const key = item.localDate.slice(0, 7);
    let section = out[out.length - 1];
    if (!section || section.key !== key) {
      const [y, m] = key.split('-');
      section = { key, label: `${MONTHS[Number(m) - 1] ?? ''} ${y}`, count: 0, items: [] };
      out.push(section);
    }
    section.items.push(item);
  }
  for (const s of out) s.count = Math.max(counts.get(s.key) ?? 0, s.items.length);
  return out;
}

/** Note above the grid on someone else's profile when check-ins come from shared crews. */
export function sharedCrewsNote(crews: readonly { name: string }[]): { lead: string; names: string; tail: string } | null {
  if (!crews.length) return null;
  if (crews.length === 1) return { lead: 'Check-ins from ', names: crews[0]!.name, tail: ', the crew you share' };
  return { lead: 'Check-ins from crews you share: ', names: crews.map(c => c.name).join(', '), tail: '' };
}

/** Text tile for a check-in with no media. */
export function checkInTileText(item: Pick<ProfileCheckInItem, 'note' | 'activity'>): string {
  return item.note?.trim() || item.activity?.trim() || 'Checked in';
}
