import type { SupabaseClient } from '@supabase/supabase-js';
import { WORKOUT_MATCH_ANNOUNCEMENT, type AnnouncementDeps } from './announcements';

export function announcementDeps(admin: SupabaseClient, push: AnnouncementDeps['push']): AnnouncementDeps {
  return {
    candidates: async now => {
      const { data, error } = await admin.rpc('workout_match_announcement_candidates', {
        _announcement: WORKOUT_MATCH_ANNOUNCEMENT.id, _now: now.toISOString(), _limit: 500,
      });
      if (error) throw new Error(error.message);
      return data ?? [];
    },
    claim: async (userId, announcement) => {
      const { data, error } = await admin.rpc('claim_announcement', { _user_id: userId, _announcement: announcement });
      if (error) throw new Error(error.message);
      return data === true;
    },
    finish: async (userId, announcement, status) => {
      const { error } = await admin.from('announcement_sends')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('user_id', userId).eq('announcement', announcement);
      if (error) console.error('[announcement] status recording failed', error.message);
    },
    push,
  };
}