import { activitySection } from './profile-social';
import type { ActivityDeepLinkKind } from './activity-deeplink';

export type ActivityRow = {
  key: string; kind: ActivityDeepLinkKind; actorId: string; name: string; avatar: string | null;
  text: string; createdAt: string; read: boolean; groupId: string | null; groupName: string;
  postId: string | null; commentId: string | null; targetId: string | null;
  /** New version: the exact check-in a cheer or reply belongs to. */
  checkInId?: string | null;
  media: string | null; mediaKind: string | null; canFollow: boolean; canCheckIn: boolean; relationship: string;
  /** Unread when Activity opened; stays in the NEW section for the whole visit. */
  isNew?: boolean;
};

export type ActivitySectionLabel = 'NEW' | 'TODAY' | 'THIS WEEK' | 'EARLIER';

/** NEW wins over the time sections, so new and old rows never share a section or a group. */
export function activityRowSection(row: Pick<ActivityRow, 'createdAt' | 'isNew'>, now = new Date()): ActivitySectionLabel {
  return row.isNew ? 'NEW' : activitySection(row.createdAt, now);
}

export type ActivityBadgeIcon = 'message' | 'heart' | 'flame' | 'zap' | 'hand' | 'plus' | 'check' | 'sparkles' | 'rotate' | 'dumbbell' | 'at' | 'trophy';
export type ActivityBadge = { color: string; icon: ActivityBadgeIcon; filled: boolean };

const badge = (color: string, icon: ActivityBadgeIcon, filled = false): ActivityBadge => ({ color, icon, filled });

/** Avatar type badge per kind; null means no badge (system circles and request rows). */
export const ACTIVITY_BADGES: Record<ActivityDeepLinkKind, ActivityBadge | null> = {
  message: badge('#7C3AED', 'message', true),
  comment: badge('#3B82F6', 'message'),
  reply: badge('#3B82F6', 'message'),
  post_comment: badge('#3B82F6', 'message'),
  comment_like: badge('#EF4444', 'heart', true),
  reaction: badge('#F59E0B', 'flame'),
  checkin: badge('#22C55E', 'zap', true),
  nudge: badge('#EA580C', 'hand'),
  join: badge('#0EA5E9', 'plus'),
  follow: badge('#0EA5E9', 'plus'),
  follow_accepted: badge('#0EA5E9', 'check'),
  pact_signed: badge('#7C3AED', 'sparkles'),
  pact_restart: badge('#7C3AED', 'rotate'),
  plan_invite: badge('#7C3AED', 'dumbbell'),
  tag: badge('#7C3AED', 'at'),
  milestone: badge('#D97706', 'trophy'),
  reminder: null,
  crew_approved: null,
  pact_complete: null,
  crew_request: null,
  follow_request: null,
};

export const ACTIVITY_SYSTEM_KINDS = ['reminder', 'crew_approved', 'pact_complete'] as const;

export type ActivityActor = { id: string; name: string; avatar: string | null };
export type ActivityDisplayRow = ActivityRow & {
  grouped: boolean;
  groupKind: 'people' | 'posts' | null;
  groupText: string | null;
  groupActorLabel: string | null;
  actors: ActivityActor[];
};

function localDay(iso: string) {
  const date = new Date(iso);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function actorsFor(rows: ActivityRow[]): ActivityActor[] {
  const seen = new Set<string>();
  return rows.filter(row => {
    if (seen.has(row.actorId)) return false;
    seen.add(row.actorId);
    return true;
  }).map(row => ({ id: row.actorId, name: row.name, avatar: row.avatar }));
}

function peopleLabel(actors: ActivityActor[]) {
  const first = actors[0]?.name ?? 'Someone';
  if (actors.length === 2) return `${first} and ${actors[1]?.name}`;
  return `${first} and ${actors.length - 1} others`;
}

function peopleBucket(row: ActivityRow, now: Date): string | null {
  const section = activityRowSection(row, now);
  if (row.kind === 'message' && row.groupId) return `${section}:message:${row.groupId}`;
  if (row.kind === 'follow') return `${section}:follow`;
  if (['checkin', 'join', 'pact_signed'].includes(row.kind) && row.groupId) return `${section}:${row.kind}:${row.groupId}:${localDay(row.createdAt)}`;
  if ((row.kind === 'reaction' || row.kind === 'comment') && row.postId) return `${section}:${row.kind}:${row.postId}${row.checkInId ? `:${row.checkInId}` : ''}`;
  return null;
}

function grouped(rows: ActivityRow[], groupKind: 'people' | 'posts'): ActivityDisplayRow {
  const latest = rows[0]!;
  const actors = actorsFor(rows);
  const postCount = new Set(rows.map(row => row.postId)).size;
  const actorLabel = peopleLabel(actors);
  let groupText: string;
  if (latest.kind === 'message') {
    const label = actors.length === 1 ? latest.name : `${latest.name} and ${actors.length - 1} ${actors.length === 2 ? 'other' : 'others'}`;
    groupText = `${label} sent ${rows.length} messages in ${latest.groupName}`;
    return {
      ...latest, key: `group:${rows.map(row => row.key).join('|')}`, read: rows.every(row => row.read),
      canFollow: false, canCheckIn: false, relationship: 'none', grouped: true, groupKind: 'people',
      groupText, groupActorLabel: label, actors,
    };
  }
  if (groupKind === 'posts') {
    groupText = `${latest.name} ${latest.kind === 'reaction' ? 'reacted to' : 'commented on'} ${postCount} of your check-ins`;
  } else if (latest.kind === 'follow') {
    groupText = `${actorLabel} started following you`;
  } else if (latest.kind === 'checkin') {
    groupText = `${actorLabel} checked in`;
  } else if (latest.kind === 'join') {
    groupText = `${actorLabel} joined ${latest.groupName}`;
  } else if (latest.kind === 'pact_signed') {
    groupText = `${actorLabel} made the pact in ${latest.groupName}`;
  } else {
    groupText = `${actorLabel} ${latest.kind === 'reaction' ? 'reacted to' : 'commented on'} your check-in`;
  }
  return {
    ...latest,
    key: `group:${rows.map(row => row.key).join('|')}`,
    read: rows.every(row => row.read),
    canFollow: false,
    canCheckIn: false,
    relationship: 'none',
    grouped: true,
    groupKind,
    groupText,
    groupActorLabel: groupKind === 'posts' ? latest.name : actorLabel,
    actors,
  };
}

function single(row: ActivityRow): ActivityDisplayRow {
  if (row.kind === 'message' && row.groupName) row = { ...row, text: `sent a message in ${row.groupName}` };
  return { ...row, grouped: false, groupKind: null, groupText: null, groupActorLabel: null, actors: actorsFor([row]) };
}

/** Groups only inside each visible time section; input may be in any order. */
export function groupActivityRows(input: ActivityRow[], now = new Date()): ActivityDisplayRow[] {
  const rows = [...input].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const used = new Set<string>();
  const output: ActivityDisplayRow[] = [];

  // First consume buckets where several people acted on one check-in/day, or followed you.
  for (const row of rows) {
    if (used.has(row.key)) continue;
    const bucket = peopleBucket(row, now);
    if (!bucket) continue;
    const matches = rows.filter(candidate => !used.has(candidate.key) && peopleBucket(candidate, now) === bucket);
    if (row.kind === 'message' ? matches.length < 2 : actorsFor(matches).length < 2) continue;
    matches.forEach(candidate => used.add(candidate.key));
    output.push(grouped(matches, 'people'));
  }

  // Then combine one person's activity across distinct check-ins you own.
  for (const row of rows) {
    if (used.has(row.key) || !row.postId || !['reaction', 'comment'].includes(row.kind) || !row.text.includes('your check-in')) continue;
    const matches = rows.filter(candidate => !used.has(candidate.key) && candidate.actorId === row.actorId && candidate.kind === row.kind
      && candidate.postId && candidate.text.includes('your check-in')
      && activityRowSection(candidate, now) === activityRowSection(row, now));
    if (new Set(matches.map(candidate => candidate.postId)).size < 2) continue;
    matches.forEach(candidate => used.add(candidate.key));
    output.push(grouped(matches, 'posts'));
  }

  for (const row of rows) if (!used.has(row.key)) output.push(single(row));
  return output.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
