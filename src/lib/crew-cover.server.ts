import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { isCrewCoverPath } from './crew-cover';
export type CrewCoverRow = { id: string; owner_id: string; cover_path: string | null; about: string | null };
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
