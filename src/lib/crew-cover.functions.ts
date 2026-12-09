import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
import { canManageCrewCover, crewAccessLabel, isCrewCoverPath } from './crew-cover';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import type { CrewCoverRow } from './crew-cover.server';
type Groups = Database['public']['Tables']['groups'];
type CoverDatabase = Omit<Database, 'public'> & { public: Omit<Database['public'], 'Tables'> & { Tables: Omit<Database['public']['Tables'], 'groups'> & { groups: Omit<Groups, 'Row' | 'Insert' | 'Update'> & { Row: Groups['Row'] & { cover_path: string | null }; Insert: Groups['Insert'] & { cover_path?: string | null }; Update: Groups['Update'] & { cover_path?: string | null } } } } };
const coverClient = (client: SupabaseClient<Database>) => client as unknown as SupabaseClient<CoverDatabase>;
const input = z.object({ groupId: z.string().uuid() });
export const getCrewCover = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).inputValidator(v => input.parse(v)).handler(async ({ data, context }) => {
  // Fold membership into the existing group read, leaving the second read for
  // the owner's private version flags (the same flags discovery uses).
  const { data: raw, error } = await context.supabase.from('groups').select('id,owner_id,cover_path,about,kind,discoverable,is_public,ended_at,group_members!inner(user_id)').eq('id', data.groupId).eq('group_members.user_id', context.userId).is('ended_at', null).maybeSingle();
  if (error) throw new Error("Couldn't load this crew.");
  const crew = raw as unknown as CrewCoverRow | null;
  if (!crew) return null;
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data: owner, error: ownerError } = await supabaseAdmin.from('profiles').select('new_version_enabled,app_version').eq('id', crew.owner_id).maybeSingle();
  if (ownerError) throw new Error("Couldn't load this crew.");
  const { signCrewCovers } = await import('./crew-cover.server');
  const urls = await signCrewCovers(supabaseAdmin, [crew]);
  const accessCrew = raw as unknown as { kind: string; discoverable: boolean; ended_at: string | null; is_public: boolean };
  return { coverUrl: crew.cover_path ? urls.get(crew.cover_path) ?? null : null, about: crew.about, kind: accessCrew.kind, access: crewAccessLabel(accessCrew, owner), isPublic: accessCrew.is_public === true, isOwner: canManageCrewCover(context.userId, crew.owner_id) };
});
export const setCrewCover = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((v: FormData) => {
  const { groupId } = input.parse({ groupId: v.get('groupId') });
  const file = v.get('file');
  if (!(file instanceof Blob) || file.type !== 'image/jpeg' || !file.size || file.size > 5 * 1024 * 1024) throw new Error('Choose a JPEG photo under 5 MB.');
  return { groupId, file };
}).handler(async ({ data, context }) => {
  const { data: raw, error } = await context.supabase.from('groups').select('id,owner_id,cover_path,about').eq('id', data.groupId).is('ended_at', null).maybeSingle();
  const crew = raw as unknown as CrewCoverRow | null;
  if (error || !crew || !canManageCrewCover(context.userId, crew.owner_id)) throw new Error('Only the crew owner can change its cover.');
  const bytes = new Uint8Array(await data.file.arrayBuffer());
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255) throw new Error('Choose a JPEG photo.');
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { ensureCrewCoverBucket } = await import('./crew-cover.server');
  await ensureCrewCoverBucket(supabaseAdmin);
  const storage = supabaseAdmin.storage.from('crew-covers');
  const path = `${crew.id}/${crypto.randomUUID()}.jpg`;
  const { error: upload } = await storage.upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
  if (upload) throw new Error("Couldn't upload the cover. Try again.");
  // Compare-and-swap also rejects a concurrent replacement or owner transfer.
  let write = coverClient(context.supabase).from('groups').update({ cover_path: path }).eq('id', crew.id).eq('owner_id', context.userId);
  write = crew.cover_path ? write.eq('cover_path', crew.cover_path) : write.is('cover_path', null);
  const { data: saved, error: update } = await write.select('id').maybeSingle();
  if (update || !saved) { await storage.remove([path]); throw new Error("Couldn't save the cover. Try again."); }
  if (crew.cover_path && isCrewCoverPath(crew.id, crew.cover_path)) {
    const { error: cleanup } = await storage.remove([crew.cover_path]);
    if (cleanup) console.error('Crew cover cleanup failed', cleanup.message);
  }
  return { ok: true };
});
export const removeCrewCover = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(v => input.parse(v)).handler(async ({ data, context }) => {
  const { data: raw, error } = await context.supabase.from('groups').select('id,owner_id,cover_path,about').eq('id', data.groupId).is('ended_at', null).maybeSingle();
  const crew = raw as unknown as CrewCoverRow | null;
  if (error || !crew || !canManageCrewCover(context.userId, crew.owner_id)) throw new Error('Only the crew owner can remove its cover.');
  if (!crew.cover_path) return { ok: true };
  const { data: saved, error: update } = await coverClient(context.supabase).from('groups').update({ cover_path: null }).eq('id', crew.id).eq('owner_id', context.userId).eq('cover_path', crew.cover_path).select('id').maybeSingle();
  if (update || !saved) throw new Error("Couldn't remove the cover. Try again.");
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  if (isCrewCoverPath(crew.id, crew.cover_path)) {
    const { error: cleanup } = await supabaseAdmin.storage.from('crew-covers').remove([crew.cover_path]);
    if (cleanup) console.error('Crew cover cleanup failed', cleanup.message);
  }
  return { ok: true };
});
