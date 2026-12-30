import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { clearCrewCover, managedCoverCrew, readCrewCover, saveCrewCover } from '../crew-cover.server';

const key = process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? '';
const base = 'http://127.0.0.1:8001';
const JOSE = '5f368c58-3517-4dae-98e3-05c649f97f70', PACTARA = '301aad1f-fb03-47a9-84cc-8c8dd176cbed';
type Db = SupabaseClient<Database>;
function client(token: string): Db {
  return createClient<Database>(base, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => {
    const headers = new Headers(init?.headers); headers.set('apikey', key);
    if (token === key && key.startsWith('sb_')) headers.delete('Authorization'); else headers.set('Authorization', `Bearer ${token}`);
    return fetch(input, { ...init, headers });
  } } });
}
const admin = client(key);
const members = new Map<string, Db>(), groups: string[] = [];
const other = randomUUID();
const jpeg = () => new Blob([new Uint8Array([255, 216, 255, 217])], { type: 'image/jpeg' });
const as = (userId: string, groupId: string) => ({ member: members.get(userId)!, admin, userId, groupId });

async function crew({ owner = PACTARA, isPublic = true, join = [] as string[] } = {}) {
  const { data, error } = await admin.from('groups').insert({ name: `Temporary cover ${randomUUID().slice(0, 8)}`, owner_id: owner }).select('id').single();
  if (error) throw error;
  groups.push(data.id);
  await admin.from('group_members').insert([owner, ...join].map(user_id => ({ group_id: data.id, user_id })));
  if (isPublic) { const { error: open } = await admin.from('groups').update({ is_public: true }).eq('id', data.id); if (open) throw open; }
  return data.id;
}
const coverOf = async (id: string) => (await admin.from('groups').select('cover_path').eq('id', id).single()).data?.cover_path ?? null;
const files = async (id: string) => ((await admin.storage.from('crew-covers').list(id)).data ?? []).map(f => `${id}/${f.name}`);
async function refused(userId: string, id: string) {
  const before = await coverOf(id);
  await expect(saveCrewCover(as(userId, id), jpeg())).rejects.toThrow('Only the crew owner');
  await expect(clearCrewCover(as(userId, id))).rejects.toThrow('Only the crew owner');
  expect((await readCrewCover(as(userId, id)))?.canManageCover ?? false).toBe(false);
  expect(await coverOf(id)).toBe(before);
}

describe.skipIf(!key)("José manages the covers of Pactara's public crews", () => {
  beforeAll(async () => {
    for (const id of [JOSE, PACTARA, other]) {
      const email = `${randomUUID()}@example.com`, password = randomUUID();
      const response = await fetch(`${base}/auth/v1/admin/users`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ id, email, password, email_confirm: true }) });
      if (!response.ok) throw new Error(`Draft setup failed: ${response.status}`);
      members.set(id, client(''));
      const session = await fetch(`${base}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      members.set(id, client((await session.json()).access_token));
    }
  });
  afterAll(async () => {
    for (const id of groups) {
      const left = await files(id); if (left.length) await admin.storage.from('crew-covers').remove(left);
      await admin.from('groups').delete().eq('id', id);
    }
    for (const id of members.keys()) await admin.auth.admin.deleteUser(id);
  });

  it.each([['before joining', []], ['as a member', [JOSE]]] as const)('adds, replaces and removes %s, keeping one file at most', async (_when, join) => {
    const id = await crew({ join: [...join] });
    expect(await readCrewCover(as(JOSE, id))).toMatchObject({ canManageCover: true, isOwner: false, coverUrl: null });
    await saveCrewCover(as(JOSE, id), jpeg());
    const first = await coverOf(id);
    expect(await files(id)).toEqual([first]);
    await saveCrewCover(as(JOSE, id), jpeg());
    const second = await coverOf(id);
    expect(second).not.toBe(first);
    expect(await files(id)).toEqual([second]);
    await clearCrewCover(as(JOSE, id));
    expect(await coverOf(id)).toBeNull();
    expect(await files(id)).toEqual([]);
  });
  it("is refused on someone else's public crew, a private Pactara crew and an ended one", async () => {
    await refused(JOSE, await crew({ owner: other, join: [JOSE] }));
    await refused(JOSE, await crew({ isPublic: false, join: [JOSE] }));
    const ended = await crew({ join: [JOSE] });
    const { error } = await admin.from('groups').update({ ended_at: new Date().toISOString() }).eq('id', ended);
    expect(error).toBeNull();
    await refused(JOSE, ended);
  });
  it('any other member is refused on a Pactara crew, and learns nothing before joining', async () => {
    await refused(other, await crew({ join: [other] }));
    const id = await crew();
    expect(await readCrewCover(as(other, id))).toBeNull();
    expect(await managedCoverCrew(admin, other, id)).toBeNull();
    await refused(other, id);
  });
  it('owners add, replace and remove as before, private or public', async () => {
    for (const [owner, isPublic] of [[other, false], [PACTARA, true]] as const) {
      const id = await crew({ owner, isPublic });
      expect(await readCrewCover(as(owner, id))).toMatchObject({ canManageCover: true, isOwner: true });
      await saveCrewCover(as(owner, id), jpeg());
      await saveCrewCover(as(owner, id), jpeg());
      expect(await files(id)).toEqual([await coverOf(id)]);
      await clearCrewCover(as(owner, id));
      expect(await coverOf(id)).toBeNull();
    }
  });
  it('a replacement refused half way rolls back to the old cover', async () => {
    const id = await crew();
    await saveCrewCover(as(JOSE, id), jpeg());
    const old = await coverOf(id);
    // The first write (clear) passes and the second is refused by guard_crew_cover: wrong folder.
    const { error } = await admin.rpc('swap_public_crew_cover', { _group: id, _owner: PACTARA, _expected: old!, _new: `${randomUUID()}/${randomUUID()}.jpg` });
    expect(error).not.toBeNull();
    expect(await coverOf(id)).toBe(old);
  });
  it('a failed save keeps the old cover and its file, and cleans up the new one', async () => {
    const id = await crew();
    await saveCrewCover(as(JOSE, id), jpeg());
    const old = await coverOf(id);
    const rpc = vi.spyOn(admin, 'rpc').mockResolvedValueOnce({ data: null, error: { code: 'P0001', message: 'refused' } } as never);
    await expect(saveCrewCover(as(JOSE, id), jpeg())).rejects.toThrow("Couldn't save the cover");
    rpc.mockRestore();
    expect(await coverOf(id)).toBe(old);
    expect(await files(id)).toEqual([old]);
  });
  it('a lost reply after a finished save counts as saved', async () => {
    const id = await crew();
    await saveCrewCover(as(JOSE, id), jpeg());
    const old = await coverOf(id), real = admin.rpc.bind(admin);
    const rpc = vi.spyOn(admin, 'rpc').mockImplementationOnce(((...args: Parameters<Db['rpc']>) => Promise.resolve(real(...args)).then(() => ({ data: null, error: { code: '', message: 'fetch failed' } }))) as never);
    await saveCrewCover(as(JOSE, id), jpeg());
    rpc.mockRestore();
    expect(await coverOf(id)).not.toBe(old);
    expect(await files(id)).toEqual([await coverOf(id)]);
  });
  it('a cover changed by someone else meanwhile is not overwritten', async () => {
    const id = await crew();
    const { data } = await admin.rpc('swap_public_crew_cover', { _group: id, _owner: PACTARA, _expected: `${id}/${randomUUID()}.jpg`, _new: `${id}/${randomUUID()}.jpg` });
    expect(data).toBe(false);
    expect(await coverOf(id)).toBeNull();
  });
  it('José gets no direct way in: not the function, the crew row or the storage', async () => {
    const id = await crew({ join: [JOSE] }), jose = members.get(JOSE)!, path = `${id}/${randomUUID()}.jpg`;
    expect((await jose.rpc('swap_public_crew_cover', { _group: id, _owner: PACTARA, _expected: null as unknown as string, _new: path })).error).not.toBeNull();
    await jose.from('groups').update({ cover_path: path }).eq('id', id);
    await jose.from('groups').update({ name: 'Renamed' }).eq('id', id);
    expect((await jose.storage.from('crew-covers').upload(path, jpeg(), { contentType: 'image/jpeg' })).error).not.toBeNull();
    expect((await admin.from('groups').select('cover_path,name').eq('id', id).single()).data).toMatchObject({ cover_path: null, name: expect.stringContaining('Temporary cover') });
  });
  it('rejects a file that is not a JPEG', async () => {
    const id = await crew();
    await expect(saveCrewCover(as(JOSE, id), new Blob(['nope'], { type: 'image/jpeg' }))).rejects.toThrow('Choose a JPEG photo');
    expect(await files(id)).toEqual([]);
  });
});
