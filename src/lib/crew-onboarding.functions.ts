import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { crewIdInput } from './crew-join';
import { signupCrews } from './signup-crews';

export const getSignupCrews = createServerFn({ method: 'GET' }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { discoveryCrews } = await import('./crew-join.server');
  const crews = await discoveryCrews(supabaseAdmin, context.userId, 'signup');
  return { crews: signupCrews(crews.map(crew => ({ ...crew, emoji: crew.emoji ?? '🔥', createdAt: crew.createdAt ?? '', recentCheckIns: crew.recentCheckIns ?? 0 }))) };
});

export type CrewDiscoveryPrompt = { show: boolean; name?: string; about?: string | null };
export const claimCrewDiscoveryPrompt = createServerFn({ method: 'POST' }).middleware([requireSupabaseAuth]).inputValidator(input => crewIdInput.parse(input)).handler(async ({ data, context }) => {
  const { data: result, error } = await (context.supabase.rpc as unknown as (
    fn: 'claim_crew_discovery_prompt',
    args: { _group_id: string },
  ) => PromiseLike<{ data: CrewDiscoveryPrompt | null; error: { message: string } | null }>)('claim_crew_discovery_prompt', { _group_id: data.groupId });
  if (error) throw new Error('Could not load crew settings.');
  return result as CrewDiscoveryPrompt;
});