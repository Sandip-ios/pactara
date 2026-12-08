import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { isCrewCoverPath } from './crew-cover';
export type CrewCoverRow = { id: string; owner_id: string; cover_path: string | null; about: string | null };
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
