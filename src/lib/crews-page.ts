import type { DiscoveryCrew } from './crew-join';

export type CrewsTab = 'yours' | 'find';
export function crewsTab(value: unknown, memberCount: number): CrewsTab {
  return value === 'yours' || value === 'find' ? value : memberCount > 0 ? 'yours' : 'find';
}
export function crewIsFull(crew: Pick<DiscoveryCrew, 'limit' | 'memberCount'>) {
  return crew.limit !== null && crew.memberCount >= crew.limit;
}
export const PUBLIC_STACK_LIMIT = 30;
export const crewMemberLabel = (count: number) => `${count} ${count === 1 ? 'member' : 'members'}`;
export function discoverySections(crews: DiscoveryCrew[]) {
  const other = crews.filter(c => !c.isMember);
  const publicCrews = other.filter(c => c.isPublic);
  return {
    publicCrews,
    publicStack: publicCrews.slice(0, PUBLIC_STACK_LIMIT),
    showAllPublic: publicCrews.length > PUBLIC_STACK_LIMIT,
    privateCrews: other.filter(c => !c.isPublic).sort((a, b) => Number(crewIsFull(a)) - Number(crewIsFull(b))),
  };
}
export type CrewRowSubtitle = { solo: boolean; access: string | null; count: string };
/**
 * The one solo rule for the whole app: a crew gets the solo view only when its
 * stored kind is 'solo'. A group crew with one member (a new public crew, or a
 * private one before anyone joins) is a crew, so every screen that decides
 * "solo or crew" asks this instead of counting members.
 */
export function crewIsSolo(crew: { kind: string | null | undefined }): boolean {
  return crew.kind === 'solo';
}
/**
 * The crews-list row line. "Just you" belongs to solo crews only: a group crew
 * with one member (a new public crew, or a private one before anyone joins)
 * reads like any other crew, with its access label and today count.
 */
export function crewRowSubtitle(crew: {
  kind: string | null | undefined;
  accessLabel: string | null;
  isPublic: boolean;
  memberCount: number;
  doneCount: number;
}): CrewRowSubtitle {
  if (crewIsSolo(crew)) return { solo: true, access: null, count: '' };
  return {
    solo: false,
    access: crew.accessLabel,
    count: crew.isPublic
      ? `${crew.doneCount} in today`
      : `${crew.doneCount} of ${crew.memberCount} in today`,
  };
}
export const crewFrequency = (days: number) => days === 7 ? 'daily' : `${days}x a week`;
export function crewEndLabel(lastDay: string | null | undefined) {
  if (!lastDay) return null;
  const date = new Date(`${lastDay}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
