import type { SupabaseClient } from '@supabase/supabase-js';

/** Same signed timestamp as signPact; a signup crew has no other members to notify. */
export async function signSignupCreator(db: SupabaseClient, groupId: string, userId: string) {
  const { data: row, error } = await db.from('group_members')
    .select('id,pact_signed_at,personal_goal').eq('group_id', groupId).eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!row) throw new Error("You're not a member of this crew.");
  // Signup already offered an optional goal. Empty means skipped, not an
  // unanswered classic goal (NULL), which would send this creator to /goal.
  if (row.personal_goal === null) {
    const { error: goalError } = await db.from('group_members')
      .update({ personal_goal: '' }).eq('id', row.id).is('personal_goal', null);
    if (goalError) throw new Error(goalError.message);
  }
  if (row.pact_signed_at) return { ok: true, signedAt: String(row.pact_signed_at) };
  const now = new Date().toISOString();
  const { data: signed, error: saveError } = await db.from('group_members')
    .update({ pact_signed_at: now }).eq('id', row.id).is('pact_signed_at', null)
    .select('pact_signed_at').maybeSingle();
  if (saveError) throw new Error(saveError.message);
  if (signed?.pact_signed_at) return { ok: true, signedAt: String(signed.pact_signed_at) };
  // Another request may have signed it while this request was in flight.
  const { data: current, error: readError } = await db.from('group_members')
    .select('pact_signed_at').eq('id', row.id).maybeSingle();
  if (readError || !current?.pact_signed_at) throw new Error('Could not sign your crew pact. Please try again.');
  return { ok: true, signedAt: String(current.pact_signed_at) };
}