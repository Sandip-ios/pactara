import type { DiscoveryCrew } from './crew-join';

export type CrewsTab = 'yours' | 'find';
export function crewsTab(value: unknown, memberCount: number): CrewsTab {
  return value === 'yours' || value === 'find' ? value : memberCount > 0 ? 'yours' : 'find';
}
export function crewIsFull(crew: Pick<DiscoveryCrew, 'limit' | 'memberCount'>) {
  return crew.limit !== null && crew.memberCount >= crew.limit;
}
export function discoverySections(crews: DiscoveryCrew[]) {
  const other = crews.filter(c => !c.isMember);
  return {
    publicCrews: other.filter(c => c.isPublic),
    privateCrews: other.filter(c => !c.isPublic).sort((a, b) => Number(crewIsFull(a)) - Number(crewIsFull(b))),
  };
}
export const crewFrequency = (days: number) => days === 7 ? 'daily' : `${days}x a week`;
export function crewEndLabel(lastDay: string | null | undefined) {
  if (!lastDay) return null;
  const date = new Date(`${lastDay}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}
