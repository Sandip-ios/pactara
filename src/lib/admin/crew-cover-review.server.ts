import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { isCrewCoverPath } from '../crew-cover';

type ReviewDatabase = Omit<Database, 'public'> & {
  public: Omit<Database['public'], 'Functions'> & {
    Functions: Omit<Database['public']['Functions'], 'complete_crew_cover_review'> & {
      // The database function takes a nullable text argument and compares it with
      // IS DISTINCT FROM, so a crew without a cover is a valid expected path.
      complete_crew_cover_review: { Args: { _id: string; _expected_path: string | null }; Returns: undefined };
    };
  };
};

/** Caller has verified founder access. Delete first so a storage failure stays retryable. */
export async function removeReportedCrewCover(db: SupabaseClient<Database>, reportId: string) {
  const { data: report, error } = await db.from('content_reports').select('target_type,target_id,group_id,status').eq('id', reportId).maybeSingle();
  if (error || !report || report.target_type !== 'crew' || !report.target_id || report.target_id !== report.group_id) throw new Error('Invalid crew report.');
  if (report.status !== 'open') return;
  const { data: raw, error: crewError } = await db.from('groups').select('id,cover_path').eq('id', report.target_id).maybeSingle();
  const crew = raw as unknown as { id: string; cover_path: string | null } | null;
  if (crewError || !crew) throw new Error('Crew not found.');
  if (crew.cover_path) {
    if (!isCrewCoverPath(crew.id, crew.cover_path)) throw new Error('Invalid crew cover path.');
    const { error: storageError } = await db.storage.from('crew-covers').remove([crew.cover_path]);
    if (storageError) throw new Error("Couldn't remove the cover file. Try again.");
  }
  // Reject a concurrent replacement rather than clearing a newer, unreviewed cover.
  const { error: reviewError } = await (db as unknown as SupabaseClient<ReviewDatabase>).rpc('complete_crew_cover_review', { _id: reportId, _expected_path: crew.cover_path });
  if (reviewError) throw new Error('Could not review this cover. Reload the report and try again.');
}