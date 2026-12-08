import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { ensureCrewCoverBucket } from '../crew-cover.server';

function storageClient(storage: object) { return { storage } as unknown as SupabaseClient<Database>; }
describe('production crew cover storage provisioning', () => {
  it('creates the missing crew-covers bucket as private before an upload', async () => {
    const createBucket = vi.fn().mockResolvedValue({ data: { name: 'crew-covers' }, error: null });
    const getBucket = vi.fn().mockResolvedValue({ data: null, error: { message: 'Not found' } });
    await ensureCrewCoverBucket(storageClient({ getBucket, createBucket }));
    expect(createBucket).toHaveBeenCalledWith('crew-covers', { public: false });
  });
  it('leaves an existing private bucket unchanged', async () => {
    const createBucket = vi.fn();
    await ensureCrewCoverBucket(storageClient({ getBucket: vi.fn().mockResolvedValue({ data: { public: false }, error: null }), createBucket }));
    expect(createBucket).not.toHaveBeenCalled();
  });
  it('accepts a concurrent private bucket creation', async () => {
    const getBucket = vi.fn().mockResolvedValueOnce({ data: null }).mockResolvedValueOnce({ data: { public: false } });
    await ensureCrewCoverBucket(storageClient({ getBucket, createBucket: vi.fn().mockResolvedValue({ error: { message: 'Already exists' } }) }));
    expect(getBucket).toHaveBeenCalledTimes(2);
  });
  it('refuses a public crew-cover bucket', async () => {
    await expect(ensureCrewCoverBucket(storageClient({ getBucket: vi.fn().mockResolvedValue({ data: { public: true } }) }))).rejects.toThrow('must be private');
  });
  it('does not hide failed provisioning', async () => {
    await expect(ensureCrewCoverBucket(storageClient({ getBucket: vi.fn().mockResolvedValue({ data: null }), createBucket: vi.fn().mockResolvedValue({ error: { message: 'Unavailable' } }) }))).rejects.toThrow("Couldn't prepare");
  });
});