import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { cleanHandle, canApplyPendingFollow, type PublicProfile } from './public-profile';

const handleInput = z.object({ handle: z.string().max(60) });

/** Signed-out profile page data. Returns only the fields in PublicProfile. */
export const getPublicProfile = createServerFn({ method: 'GET' })
  .inputValidator((input) => handleInput.parse(input))
  .handler(async ({ data }): Promise<PublicProfile> => {
    const handle = cleanHandle(data.handle);
    if (!handle) return { state: 'unavailable' };
    try {
      const { loadPublicProfile } = await import('./public-profile.server');
      return await loadPublicProfile(handle);
    } catch (e) {
      console.error('[public-profile] load failed', e);
      return { state: 'unavailable' };
    }
  });

/** Member id to follow for a saved profile link, or null (self, unavailable, blocked). */
export const resolvePendingFollow = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator((input) => handleInput.parse(input))
  .handler(async ({ data, context }): Promise<{ target: string | null }> => {
    const handle = cleanHandle(data.handle);
    if (!handle) return { target: null };
    const { loadPublicProfile, isBlockedPair } = await import('./public-profile.server');
    const profile = await loadPublicProfile(handle);
    if (profile.state === 'unavailable') return { target: null };
    const blocked = await isBlockedPair(context.userId, profile.id);
    return { target: canApplyPendingFollow(profile, context.userId, blocked) ? profile.id : null };
  });
