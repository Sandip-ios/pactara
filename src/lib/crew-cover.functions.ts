import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
const input = z.object({ groupId: z.string().uuid() });
// Who may do what lives in crew-cover.server.ts; the viewer is always the signed-in user from the middleware.
export const getCrewCover = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).inputValidator(v => input.parse(v)).handler(async ({ data, context }) => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { readCrewCover } = await import('./crew-cover.server');
  return readCrewCover({ member: context.supabase, admin: supabaseAdmin, userId: context.userId, groupId: data.groupId });
});
export const setCrewCover = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator((v: FormData) => {
  const { groupId } = input.parse({ groupId: v.get('groupId') });
  const file = v.get('file');
  if (!(file instanceof Blob) || file.type !== 'image/jpeg' || !file.size || file.size > 5 * 1024 * 1024) throw new Error('Choose a JPEG photo under 5 MB.');
  return { groupId, file };
}).handler(async ({ data, context }) => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { saveCrewCover } = await import('./crew-cover.server');
  return saveCrewCover({ member: context.supabase, admin: supabaseAdmin, userId: context.userId, groupId: data.groupId }, data.file);
});
export const removeCrewCover = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(v => input.parse(v)).handler(async ({ data, context }) => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { clearCrewCover } = await import('./crew-cover.server');
  return clearCrewCover({ member: context.supabase, admin: supabaseAdmin, userId: context.userId, groupId: data.groupId });
});
