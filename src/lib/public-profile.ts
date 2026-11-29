// Signed-out profile pages (/u/<handle>): who is shown, and what leaves the server.
import { isUnder18, memberFirstName } from './redesign-profile';
import { SHARE_ORIGIN } from './workout-share';

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const HANDLE_RE = /^[a-z0-9._-]{1,50}$/i;

export function cleanHandle(raw: string): string | null {
  const h = String(raw ?? '').trim().replace(/^@/, '');
  return HANDLE_RE.test(h) ? h : null;
}

/** Handles are matched by username first (any case), then as a member id. */
export function handleLookups(handle: string): { username: string; id: string | null } {
  return { username: handle.toLowerCase(), id: UUID_RE.test(handle) ? handle.toLowerCase() : null };
}

export type ProfileRow = {
  id: string; name: string | null; username: string | null; bio: string | null;
  avatar_url: string | null; birthday: string | null; is_private: boolean | null; app_version: string | null; new_version_enabled: boolean | null;
};

export type ProfileState = 'unavailable' | 'private' | 'public';

/**
 * Unknown or deleted accounts, anyone under 18 and classic members (who never
 * chose web visibility and can't be followed) are never shown.
 */
export function profileState(row: ProfileRow | null, today: Date = new Date()): ProfileState {
  if (!row || !row.birthday) return 'unavailable';
  if (isUnder18(row.birthday, today)) return 'unavailable';
  // Same rule as follow_user (is_new_version_user): only they can be followed.
  if (row.app_version !== 'new' || row.new_version_enabled !== true) return 'unavailable';
  return row.is_private === false ? 'public' : 'private';
}

export type PublicPlan = { name: string; coverUrl: string | null; week: number; weeks: number };
export type PublicPost = { id: string; imageUrl: string };
export type PublicProfile =
  | { state: 'unavailable' }
  | { state: 'private'; id: string; username: string | null }
  | { state: 'public'; id: string; name: string; firstName: string; username: string | null; avatarUrl: string | null; bio: string | null; plan: PublicPlan | null; posts: PublicPost[] };

export const PUBLIC_POST_CAP = 12;

/** Builds the response from a row; private and unavailable never carry bio, plan or posts. */
export function buildPublicProfile(row: ProfileRow | null, extra: { avatarUrl: string | null; plan: PublicPlan | null; posts: PublicPost[] }, today: Date = new Date()): PublicProfile {
  const state = profileState(row, today);
  if (state === 'unavailable' || !row) return { state: 'unavailable' };
  if (state === 'private') return { state, id: row.id, username: row.username };
  const name = (row.name ?? '').trim() || row.username || 'Member';
  const base = { id: row.id, name, firstName: memberFirstName(name, row.username), username: row.username, avatarUrl: extra.avatarUrl };
  return { state, ...base, bio: row.bio?.trim() || null, plan: extra.plan, posts: extra.posts.slice(0, PUBLIC_POST_CAP) };
}

export function profileUrl(handle: string) {
  return `${SHARE_ORIGIN}/u/${encodeURIComponent(handle)}`;
}

type Meta = Record<string, string>;
/** Head tags per state. Unavailable carries nothing about the person. */
export function publicProfileHead(handle: string, p: PublicProfile | undefined): { meta: Meta[]; links: { rel: string; href: string }[] } {
  if (!p || p.state === 'unavailable') {
    return { meta: [{ title: 'Pactara' }, { name: 'description', content: 'Work out with your people on Pactara.' }, { property: 'og:title', content: 'Pactara' }, { property: 'og:description', content: 'Work out with your people on Pactara.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }, { name: 'robots', content: 'noindex' }], links: [] };
  }
  const url = profileUrl(handle);
  const image = `${SHARE_ORIGIN}/api/public/og/profile/${encodeURIComponent(handle)}`;
  if (p.state === 'private') {
    const description = 'Work out with your people on Pactara.';
    return {
      meta: [
        { title: 'Pactara' }, { name: 'description', content: description },
        { property: 'og:title', content: 'Pactara' }, { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' }, { property: 'og:url', content: url },
        { property: 'og:image', content: image }, { property: 'og:image:width', content: '1200' }, { property: 'og:image:height', content: '630' },
        { name: 'twitter:card', content: 'summary_large_image' }, { name: 'twitter:title', content: 'Pactara' },
        { name: 'twitter:description', content: description }, { name: 'twitter:image', content: image },
        { name: 'robots', content: 'noindex' },
      ],
      links: [{ rel: 'canonical', href: url }],
    };
  }
  const title = p.username ? `${p.name} (@${p.username}) on Pactara` : `${p.name} on Pactara`;
  const description = p.bio || `Follow ${p.firstName} on Pactara.`;
  const meta: Meta[] = [
    { title }, { name: 'description', content: description },
    { property: 'og:title', content: title }, { property: 'og:description', content: description },
    { property: 'og:type', content: 'profile' }, { property: 'og:url', content: url },
    { property: 'og:image', content: image }, { property: 'og:image:width', content: '1200' }, { property: 'og:image:height', content: '630' },
    { name: 'twitter:card', content: 'summary_large_image' }, { name: 'twitter:title', content: title }, { name: 'twitter:description', content: description }, { name: 'twitter:image', content: image },
  ];
  return { meta, links: [{ rel: 'canonical', href: url }] };
}

/** A follow saved from a profile link is applied only to someone else, visible and not blocked. */
export function canApplyPendingFollow(target: PublicProfile, viewerId: string, blocked: boolean): target is Exclude<PublicProfile, { state: 'unavailable' }> {
  return target.state !== 'unavailable' && target.id !== viewerId && !blocked;
}
