import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { canManageCrewCover, crewAccessLabel, isCrewCoverPath } from './crew-cover';
type Db = SupabaseClient<Database>;
export type CrewCoverRow = { id: string; owner_id: string; cover_path: string | null; about: string | null; kind: string; discoverable: boolean; is_public: boolean; ended_at: string | null };
const COVER_FIELDS = 'id,owner_id,cover_path,about,kind,discoverable,is_public,ended_at';

const PACTARA_ACCOUNT_ID = '301aad1f-fb03-47a9-84cc-8c8dd176cbed';
/** People who look after the covers of Pactara's own crews without signing in as @pactara. Auth user ids only. */
const PACTARA_COVER_MANAGER_IDS: readonly string[] = ['5f368c58-3517-4dae-98e3-05c649f97f70']; // José
/**
 * The only cover rule: the crew's owner, or a listed manager on a public, active crew owned by Pactara.
 * `viewerId` must come from the auth middleware. A manager gets no other owner right.
 */
export function crewCoverRole(viewerId: string, crew: Pick<CrewCoverRow, 'owner_id' | 'is_public' | 'ended_at'>): 'owner' | 'manager' | null {
  if (canManageCrewCover(viewerId, crew.owner_id)) return 'owner';
  return PACTARA_COVER_MANAGER_IDS.includes(viewerId) && crew.owner_id === PACTARA_ACCOUNT_ID && crew.is_public === true && crew.ended_at === null ? 'manager' : null;
}
/** A crew the viewer manages without owning it. Works before they join; no query for anyone not listed. */
export async function managedCoverCrew(admin: Db, viewerId: string, groupId: string): Promise<CrewCoverRow | null> {
  if (!PACTARA_COVER_MANAGER_IDS.includes(viewerId)) return null;
  const { data, error } = await admin.from('groups').select(COVER_FIELDS).eq('id', groupId).is('ended_at', null).maybeSingle();
  if (error) throw new Error("Couldn't load this crew.");
  return data && crewCoverRole(viewerId, data) === 'manager' ? data : null;
}
type Viewer = { member: Db; admin: Db; userId: string; groupId: string };
export async function readCrewCover({ member, admin, userId, groupId }: Viewer) {
  // Membership is folded into the group read; a manager may also read before joining.
  const { data, error } = await member.from('groups').select(`${COVER_FIELDS},group_members!inner(user_id)`).eq('id', groupId).eq('group_members.user_id', userId).is('ended_at', null).maybeSingle();
  if (error) throw new Error("Couldn't load this crew.");
  const crew: CrewCoverRow | null = data ?? await managedCoverCrew(admin, userId, groupId);
  if (!crew) return null;
  // The owner's private version flags (the same flags discovery uses).
  const { data: owner, error: ownerError } = await admin.from('profiles').select('new_version_enabled,app_version').eq('id', crew.owner_id).maybeSingle();
  if (ownerError) throw new Error("Couldn't load this crew.");
  const urls = await signCrewCovers(admin, [crew]);
  return { coverUrl: crew.cover_path ? urls.get(crew.cover_path) ?? null : null, about: crew.about, kind: crew.kind, access: crewAccessLabel(crew, owner), isPublic: crew.is_public === true, isOwner: canManageCrewCover(userId, crew.owner_id), canManageCover: crewCoverRole(userId, crew) !== null };
}
async function editableCrew({ member, admin, userId, groupId }: Viewer, denied: string) {
  const { data, error } = await member.from('groups').select(COVER_FIELDS).eq('id', groupId).is('ended_at', null).maybeSingle();
  if (error) throw new Error(denied);
  const crew: CrewCoverRow | null = data ?? await managedCoverCrew(admin, userId, groupId);
  const role = crew && crewCoverRole(userId, crew);
  if (!crew || !role) throw new Error(denied);
  return { crew, role };
}
/** Compare-and-swap: false when the cover, owner or (for a manager) public/active state changed meanwhile. */
async function writeCover({ member, admin, userId }: Viewer, crew: CrewCoverRow, role: 'owner' | 'manager', path: string | null): Promise<boolean | null> {
  if (role === 'manager') {
    // One transaction, so a failed replacement always keeps the old cover. Null arguments are valid (no cover).
    const args = { _group: crew.id, _owner: crew.owner_id, _expected: crew.cover_path, _new: path } as { _group: string; _owner: string; _expected: string; _new: string };
    const { data, error } = await admin.rpc('swap_public_crew_cover', args);
    if (!error) return data === true;
    // A lost reply can hide a save that finished, or still will: check the crew's row, and only a
    // refusal from the database itself (it has a code) proves the new file is unused.
    const { data: now, error: unknown } = await admin.from('groups').select('cover_path').eq('id', crew.id).maybeSingle();
    if (!unknown && now?.cover_path === path) return true;
    return !unknown && error.code ? false : null;
  }
  let write = member.from('groups').update({ cover_path: path }).eq('id', crew.id).eq('owner_id', userId);
  write = crew.cover_path ? write.eq('cover_path', crew.cover_path) : write.is('cover_path', null);
  const { data, error } = await write.select('id').maybeSingle();
  return !error && Boolean(data);
}
async function removeOldCover(admin: Db, crew: CrewCoverRow) {
  if (!crew.cover_path || !isCrewCoverPath(crew.id, crew.cover_path)) return;
  const { error } = await admin.storage.from('crew-covers').remove([crew.cover_path]);
  if (error) console.error('Crew cover cleanup failed', error.message);
}
export async function saveCrewCover(viewer: Viewer, file: Blob) {
  const { crew, role } = await editableCrew(viewer, 'Only the crew owner can change its cover.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error('Choose a JPEG photo.');
  await ensureCrewCoverBucket(viewer.admin);
  const storage = viewer.admin.storage.from('crew-covers');
  const path = `${crew.id}/${crypto.randomUUID()}.jpg`;
  const { error: upload } = await storage.upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  if (upload) throw new Error("Couldn't upload the cover. Try again.");
  const saved = await writeCover(viewer, crew, role, path);
  if (!saved) {
    // null = outcome unknown; an unused file is safer than a crew without its photo.
    if (saved === false) await storage.remove([path]);
    throw new Error("Couldn't save the cover. Try again.");
  }
  await removeOldCover(viewer.admin, crew);
  return { ok: true };
}
export async function clearCrewCover(viewer: Viewer) {
  const { crew, role } = await editableCrew(viewer, 'Only the crew owner can remove its cover.');
  if (!crew.cover_path) return { ok: true };
  if (!await writeCover(viewer, crew, role, null)) throw new Error("Couldn't remove the cover. Try again.");
  await removeOldCover(viewer.admin, crew);
  return { ok: true };
}
/** Production-safe Storage API provisioning, after the caller's owner check. */
export async function ensureCrewCoverBucket(db: SupabaseClient<Database>) {
  const existing = await db.storage.getBucket('crew-covers');
  if (existing.data) {
    if (existing.data.public) throw new Error('Crew cover storage must be private.');
    return;
  }
  const created = await db.storage.createBucket('crew-covers', { public: false });
  if (!created.error) return;
  // Two owners can reach the first upload together; accept the winning private bucket.
  const concurrent = await db.storage.getBucket('crew-covers');
  if (!concurrent.data || concurrent.data.public) throw new Error("Couldn't prepare crew cover storage. Try again.");
}
export async function signCrewCovers(db: SupabaseClient<Database>, crews: { id: string; cover_path: string | null }[]) {
  const paths = [...new Set(crews.flatMap(c => c.cover_path && isCrewCoverPath(c.id, c.cover_path) ? [c.cover_path] : []))];
  const urls = new Map<string, string>();
  if (!paths.length) return urls;
  const { data, error } = await db.storage.from('crew-covers').createSignedUrls(paths, 3600);
  if (error) throw new Error("Couldn't load crew covers. Try again.");
  const backend = process.env['SUPABASE_URL'] ?? '';
  for (const item of data ?? []) if (item.path && item.signedUrl) urls.set(item.path, backend ? item.signedUrl.replace(backend, import.meta.env.VITE_SUPABASE_URL) : item.signedUrl);
  return urls;
}
