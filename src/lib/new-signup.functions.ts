import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';

/** Signed-out visitors can read only this one switch. */
export const getNewSignupEnabled = createServerFn({ method: 'GET' }).handler(async () => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data } = await supabaseAdmin.from('app_flags').select('enabled').eq('key', 'new_signup_enabled').maybeSingle();
  return { enabled: data?.enabled === true };
});

/** Username availability before the account exists: returns only yes or no. */
export const checkSignupUsername = createServerFn({ method: 'POST' })
  .inputValidator(input => z.object({ candidate: z.string().max(40) }).parse(input))
  .handler(async ({ data }) => {
    if (!/^[a-z0-9._]{3,30}$/.test(data.candidate)) return { available: false };
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: rows, error } = await supabaseAdmin.from('profiles').select('id').ilike('username', data.candidate.replace(/[_%\\]/g, '\\$&')).limit(1);
    if (error) throw new Error('Could not check your username. Please try again.');
    return { available: (rows ?? []).length === 0 };
  });

/** Puts an account made by the new signup on the new app version (first-open already done). */
export const finishNewSignupSetup = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: flag } = await supabaseAdmin.from('app_flags').select('enabled').eq('key', 'new_signup_enabled').maybeSingle();
    if (flag?.enabled !== true) throw new Error('New signup is not available.');
    const { data: profile } = await supabaseAdmin.from('profiles').select('created_at,new_version_seen_at').eq('id', context.userId).maybeSingle();
    if (!profile || Date.now() - new Date(profile.created_at).getTime() > 2 * 60 * 60 * 1000) throw new Error('Only new accounts can finish signup.');
    const { error } = await supabaseAdmin.from('profiles').update({ app_version: 'new', new_version_enabled: true, signup_flow: 'new', new_version_seen_at: profile.new_version_seen_at ?? new Date().toISOString() }).eq('id', context.userId);
    if (error) throw new Error('Could not finish setting up your account.');
    return { ok: true };
  });

/** New signup only: the creator is signed before leaving setup, including resumed crews. */
export const signNewSignupCrew = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ groupId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: group, error } = await context.supabase.from('groups').select('owner_id,kind')
      .eq('id', data.groupId).is('ended_at', null).maybeSingle();
    if (error || !group || group.owner_id !== context.userId || group.kind !== 'group') throw new Error('Only the crew creator can do this.');
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: profile } = await supabaseAdmin.from('profiles').select('app_version,new_version_enabled')
      .eq('id', context.userId).maybeSingle();
    if (profile?.app_version !== 'new' || profile.new_version_enabled !== true) throw new Error('New signup is not available.');
    const { signSignupCreator } = await import('@/lib/signup-pact.server');
    return signSignupCreator(supabaseAdmin, data.groupId, context.userId);
  });

/** Saves the optional "What's it about" and owner goal for a crew made in the new signup (owner only). */
export const saveSignupCrewDetails = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth])
  .inputValidator(input => z.object({ groupId: z.string().uuid(), about: z.string().max(120), goal: z.string().max(80) }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
    const { data: group } = await supabaseAdmin.from('groups').select('owner_id').eq('id', data.groupId).maybeSingle();
    if (!group || group.owner_id !== context.userId) throw new Error('Only the crew owner can do this.');
    const about = data.about.trim() || null;
    const goal = data.goal.trim() || null;
    const { error: aErr } = await supabaseAdmin.from('groups').update({ about } as never).eq('id', data.groupId);
    if (aErr) throw new Error('Could not save your crew details.');
    const { error: gErr } = await supabaseAdmin.from('group_members')
      .update({ personal_goal: goal, personal_goal_set_at: goal ? new Date().toISOString() : null })
      .eq('group_id', data.groupId).eq('user_id', context.userId);
    if (gErr) throw new Error('Could not save your goal.');
    return { ok: true };
  });
