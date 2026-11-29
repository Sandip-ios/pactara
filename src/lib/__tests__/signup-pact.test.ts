import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { signSignupCreator } from '../signup-pact.server';

function database(signedAt: string | null, goal: string | null = null) {
  const row = { id: 'membership', pact_signed_at: signedAt, personal_goal: goal };
  let saving = false;
  const update = vi.fn((values: { pact_signed_at?: string; personal_goal?: string }) => {
    if (values.pact_signed_at) { saving = true; row.pact_signed_at = values.pact_signed_at; }
    if (values.personal_goal !== undefined) row.personal_goal = values.personal_goal;
    return query;
  });
  const query = {
    select: vi.fn(() => query), eq: vi.fn(() => query), is: vi.fn(() => query), update,
    maybeSingle: vi.fn(async () => ({ data: saving ? { pact_signed_at: row.pact_signed_at } : row, error: null })),
    then: (resolve: (result: { error: null }) => unknown) => Promise.resolve({ error: null }).then(resolve),
  };
  return { db: { from: vi.fn(() => query) } as unknown as SupabaseClient, row, update, query };
}

afterEach(() => vi.useRealTimers());
describe('new-signup crew creator pact', () => {
  it('marks the creator signed on the server', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-29T08:06:00Z'));
    const { db, row, update, query } = database(null);
    await expect(signSignupCreator(db, 'crew', 'creator')).resolves.toEqual({ ok: true, signedAt: '2026-11-29T08:06:00.000Z' });
    expect(row.pact_signed_at).toBe('2026-11-29T08:06:00.000Z');
    expect(update).toHaveBeenCalledWith({ pact_signed_at: '2026-11-29T08:06:00.000Z' });
    expect(query.eq).toHaveBeenCalledWith('user_id', 'creator');
    expect(query.is).toHaveBeenCalledWith('pact_signed_at', null);
  });
  it('keeps the original signature on retries and resumed signup', async () => {
    const { db, update } = database('2026-11-28T20:00:00.000Z', 'Bench 185 by spring');
    await expect(signSignupCreator(db, 'crew', 'creator')).resolves.toEqual({ ok: true, signedAt: '2026-11-28T20:00:00.000Z' });
    expect(update).not.toHaveBeenCalled();
  });
  it('keeps an optional skipped goal blank so the creator goes straight to Home', async () => {
    const { db, row, update } = database('2026-11-28T20:00:00.000Z');
    await signSignupCreator(db, 'crew', 'creator');
    expect(row.personal_goal).toBe('');
    expect(update).toHaveBeenCalledWith({ personal_goal: '' });
    expect(row.pact_signed_at).toBe('2026-11-28T20:00:00.000Z');
  });
});