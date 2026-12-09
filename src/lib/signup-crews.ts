import type { DiscoveryCrew } from './crew-join';
import { isOnNewVersion, type VersionProfile } from './crew-discovery-rules';

export type SignupCrew = DiscoveryCrew & { emoji: string; createdAt: string; recentCheckIns: number };

/** Seven rolling days of check-ins, not copies added together across crews. */
export function recentCrewCheckIns(rows: { group_id: string | null; created_at: string }[], groupId: string, now = Date.now()) {
  return rows.filter(row => row.group_id === groupId && Date.parse(row.created_at) >= now - 7 * 86400000 && Date.parse(row.created_at) <= now).length;
}

/** Public crews always show first; private crews keep the top-3 open, active rule. */
export function signupCrews(crews: SignupCrew[]) {
  const byActivity = (a: SignupCrew, b: SignupCrew) => b.recentCheckIns - a.recentCheckIns || Date.parse(b.createdAt) - Date.parse(a.createdAt);
  const open = crews.filter(crew => !crew.isMember);
  return [
    ...open.filter(crew => crew.isPublic).sort(byActivity),
    ...open.filter(crew => !crew.isPublic && crew.memberCount > 1 && crew.limit !== null && crew.memberCount < crew.limit).sort(byActivity).slice(0, 3),
  ];
}

export function shouldPromptCrewDiscovery(crew: { ownerId: string; discoverable: boolean; endedAt: string | null; kind: string; memberCount: number; seenAt: string | null }, viewerId: string, owner: VersionProfile) {
  return crew.ownerId === viewerId && isOnNewVersion(owner) && !crew.discoverable && !crew.endedAt && crew.kind === 'group' && crew.memberCount > 1 && !crew.seenAt;
}