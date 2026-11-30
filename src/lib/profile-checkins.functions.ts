import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import type { SupabaseClient } from '@supabase/supabase-js';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import type { ProfileCheckInPage } from './profile-checkins';

type Raw = { items: { id: string; groupId: string; photoUrl: string | null; note: string | null; activity: string | null; createdAt: string; localDate: string }[]; months: { month: string; count: number }[]; sharedCrews: { id: string; name: string }[]; hasMore: boolean };

/** Profile Check-ins tab: own check-ins, or someone else's that the viewer can already see (rules in get_profile_checkins). */
export const getProfileCheckIns = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ target: z.string().uuid().nullable(), before: z.object({ at: z.string(), id: z.string().uuid() }).nullable() }).parse(i))
  .handler(async ({ context, data }): Promise<ProfileCheckInPage> => {
    const supabase = context.supabase as unknown as SupabaseClient;
    const { data: raw, error } = await supabase.rpc('get_profile_checkins' as never, { _target: data.target ?? context.userId, _before: data.before, _limit: 30 } as never);
    if (error) throw new Error('Could not load check-ins');
    const r = raw as unknown as Raw;
    const { signGridThumbs, isVideoPath } = await import('./media-urls');
    const { stabilizeSignedUrls } = await import('./stable-urls');
    // get_profile_checkins already rechecked visibility for every row, so only its paths are signed with the privileged client (follower shares sit outside crew storage rules).
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const thumbs = await signGridThumbs(supabaseAdmin as unknown as SupabaseClient, r.items.map(i => i.photoUrl));
    const items = r.items.map(i => ({ ...i, video: !!i.photoUrl && isVideoPath(i.photoUrl), thumbUrl: i.photoUrl ? (i.photoUrl.startsWith('http') ? i.photoUrl : thumbs.get(i.photoUrl) ?? null) : null }));
    const last = items[items.length - 1];
    return stabilizeSignedUrls({ items, months: r.months, sharedCrews: r.sharedCrews, hasMore: r.hasMore, next: r.hasMore && last ? { at: last.createdAt, id: last.id } : null });
  });
