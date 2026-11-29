import { buildPublicProfile, handleLookups, profileState, type ProfileRow, type PublicPlan, type PublicPost, type PublicProfile } from './public-profile';

const COLS = 'id, name, username, bio, avatar_url, birthday, is_private, app_version, new_version_enabled';

async function admin() {
  return (await import('@/integrations/supabase/client.server')).supabaseAdmin;
}

/** Username (any case) first, then member id. */
export async function findProfileRow(handle: string): Promise<ProfileRow | null> {
  const db = await admin();
  const { username, id } = handleLookups(handle);
  const byName = await db.from('profiles').select(COLS).ilike('username', username.replace(/[\\%_]/g, (c) => `\\${c}`)).limit(1).maybeSingle();
  if (byName.data) return byName.data as ProfileRow;
  if (!id) return null;
  const byId = await db.from('profiles').select(COLS).eq('id', id).maybeSingle();
  return (byId.data as ProfileRow | null) ?? null;
}

async function signAvatar(path: string | null, size = 192, format?: "origin"): Promise<string | null> {
  if (!path) return null;
  if (path.startsWith('https://')) return path;
  const { signAvatarThumbs } = await import('./media-urls');
  const url = (await signAvatarThumbs(await admin(), [path], size, format)).get(path) ?? null;
  if (!url) console.warn('[og/profile] avatar fallback: storage URL signing failed');
  return url;
}

/** OG-only recovery when the transformed URL cannot be fetched/decoded on the server. */
export async function originalPublicAvatar(handle: string): Promise<Uint8Array | null> {
  const row = await findProfileRow(handle);
  if (!row || profileState(row) === 'unavailable' || !row.avatar_url || row.avatar_url.startsWith('http')) return null;
  try {
    const { data, error } = await (await admin()).storage.from('avatars').download(row.avatar_url);
    if (error || !data) {
      console.warn('[og/profile] original avatar download failed', { reason: error?.name ?? 'no data' });
      return null;
    }
    return new Uint8Array(await data.arrayBuffer());
  } catch (error) {
    console.warn('[og/profile] original avatar download exception', { reason: error instanceof Error ? error.name : 'unknown' });
    return null;
  }
}

/** Only fields the signed-out page shows; nothing is read for unavailable profiles. */
export async function loadPublicProfile(handle: string, avatarSize = 192, avatarFormat?: "origin"): Promise<PublicProfile> {
  const row = await findProfileRow(handle);
  const state = profileState(row);
  if (state === 'unavailable' || !row) return { state: 'unavailable' };
  const avatarUrl = await signAvatar(row.avatar_url, avatarSize, avatarFormat);
  if (state === 'private') return buildPublicProfile(row, { avatarUrl, plan: null, posts: [] });
  const [plan, posts] = await Promise.all([activePlan(row.id), publicPosts(row.id)]);
  return buildPublicProfile(row, { avatarUrl, plan, posts });
}

async function activePlan(userId: string): Promise<PublicPlan | null> {
  const db = await admin();
  const { data } = await db.from('user_plans').select('current_week, plans!inner(name, cover_url, weeks, is_published)').eq('user_id', userId).eq('status', 'active').eq('plans.is_published', true).order('created_at', { ascending: false }).limit(1).maybeSingle();
  const r = data as unknown as { current_week: number | null; plans: { name: string; cover_url: string | null; weeks: number } } | null;
  if (!r) return null;
  const coverUrl = r.plans.cover_url;
  return { name: r.plans.name, coverUrl: coverUrl?.startsWith('https://') ? coverUrl : null, week: Math.max(1, r.current_week ?? 1), weeks: r.plans.weeks };
}

/** Live posts to Everyone (what a non-follower sees in the app), newest first, first photo or video frame each. */
async function publicPosts(userId: string): Promise<PublicPost[]> {
  const db = await admin();
  const { data: rows } = await db.from('social_posts').select('id').eq('user_id', userId).eq('status', 'live').eq('audience', 'everyone').order('created_at', { ascending: false }).limit(12);
  const ids = (rows ?? []).map((r) => r.id as string);
  if (!ids.length) return [];
  const { data: items } = await db.from('social_post_items').select('post_id, position, kind, path, poster_path').in('post_id', ids).order('position');
  const first = new Map<string, string>();
  for (const i of items ?? []) {
    const path = i.kind === 'photo' ? i.path : i.poster_path;
    if (path && !first.has(i.post_id)) first.set(i.post_id, path);
  }
  const { signFeedMedia } = await import('./media-urls');
  const signed = await signFeedMedia(db, [...first.values()], 'posts');
  return ids.flatMap((id) => {
    const url = signed.get(first.get(id) ?? '');
    return url ? [{ id, imageUrl: url }] : [];
  });
}

export async function isBlockedPair(a: string, b: string): Promise<boolean> {
  const db = await admin();
  const { data } = await db.from('user_blocks').select('blocker_id').or(`and(blocker_id.eq.${a},blocked_id.eq.${b}),and(blocker_id.eq.${b},blocked_id.eq.${a})`).limit(1);
  return (data ?? []).length > 0;
}
