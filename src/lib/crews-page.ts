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

export type CrewSearchCrew = DiscoveryCrew & { discoverable?: boolean };
export type CrewNamePart = { text: string; matched: boolean };

export function normalizeCrewSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

export function crewSearchCountLabel(count: number) {
  return `${count} ${count === 1 ? 'CREW' : 'CREWS'}`;
}

/** Search only the discovery list the server already allowed this member to see. */
export function searchDiscovery(crews: CrewSearchCrew[], query: string) {
  const normalized = normalizeCrewSearch(query);
  if (!normalized) return null;
  const eligible = crews.filter(crew => !crew.isMember && (crew.isPublic || crew.discoverable !== false));
  const matches = eligible.filter(crew =>
    normalizeCrewSearch(crew.name).includes(normalized)
    || normalizeCrewSearch(crew.about ?? '').includes(normalized),
  );
  const { publicCrews, privateCrews } = discoverySections(matches);
  const count = publicCrews.length + privateCrews.length;
  return { query: query.trim(), publicCrews, privateCrews, count, countLabel: crewSearchCountLabel(count) };
}

/** Split at the first name match while retaining the original spelling and accents. */
export function splitCrewName(name: string, query: string): CrewNamePart[] {
  const needle = normalizeCrewSearch(query);
  if (!needle) return [{ text: name, matched: false }];
  const characters = Array.from(name);
  const foldCharacter = (character: string) => character.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const offsets = [0];
  for (const character of characters) offsets.push((offsets.at(-1) ?? 0) + foldCharacter(character).length);
  const normalizedName = characters.map(foldCharacter).join('');
  const matchAt = normalizedName.indexOf(needle);
  if (matchAt < 0) return [{ text: name, matched: false }];
  const start = offsets.findIndex((offset, index) => index < characters.length && offset <= matchAt && matchAt < (offsets[index + 1] ?? offset));
  const end = offsets.findIndex(offset => offset >= matchAt + needle.length);
  if (start < 0 || end < 0) return [{ text: name, matched: false }];
  return [
    { text: characters.slice(0, start).join(''), matched: false },
    { text: characters.slice(start, end).join(''), matched: true },
    { text: characters.slice(end).join(''), matched: false },
  ].filter(part => part.text.length > 0);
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
