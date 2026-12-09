import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
const base = 'http://127.0.0.1:8001';
let owner = { id: '', token: '' };
const groups: string[] = [];
async function request(route: string, token: string, method = 'GET', body?: unknown) {
  if (!key) throw new Error('Draft credentials missing');
  return fetch(base + route, { method, headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
async function admin(route: string, method = 'GET', body?: unknown) {
  const r = await request(route, key ?? '', method, body);
  if (!r.ok) throw new Error(`Draft setup failed: ${r.status} ${await r.text()}`);
  const text = await r.text(); return text ? JSON.parse(text) : null;
}
async function crew(isPublic: boolean) {
  const id = (await admin('/rest/v1/groups', 'POST', { name: `Temporary cover ${randomUUID().slice(0, 8)}`, owner_id: owner.id }))[0].id as string;
  groups.push(id);
  await admin('/rest/v1/group_members', 'POST', { group_id: id, user_id: owner.id });
  if (isPublic) await admin(`/rest/v1/groups?id=eq.${id}`, 'PATCH', { is_public: true });
  return id;
}
const coverOf = async (id: string) => (await admin(`/rest/v1/groups?id=eq.${id}&select=cover_path`))[0].cover_path as string | null;
const setCover = (id: string, token: string, path: string) => request(`/rest/v1/groups?id=eq.${id}`, token, 'PATCH', { cover_path: path });
describe.skipIf(!key)('service role sets covers only on empty public crews', () => {
  beforeAll(async () => {
    const email = `${randomUUID()}@example.com`, password = randomUUID();
    owner.id = (await admin('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true })).id;
    owner.token = (await admin('/auth/v1/token?grant_type=password', 'POST', { email, password })).access_token;
  });
  afterAll(async () => {
    for (const id of groups) await admin(`/rest/v1/groups?id=eq.${id}`, 'DELETE');
    if (owner.id) await admin(`/auth/v1/admin/users/${owner.id}`, 'DELETE');
  });
  it('sets a cover on a public crew with no cover', async () => {
    const id = await crew(true), path = `${id}/${randomUUID()}.jpg`;
    expect((await setCover(id, key!, path)).ok).toBe(true);
    expect(await coverOf(id)).toBe(path);
  });
  it('cannot replace an existing cover', async () => {
    const id = await crew(true), first = `${id}/${randomUUID()}.jpg`;
    expect((await setCover(id, key!, first)).ok).toBe(true);
    expect((await setCover(id, key!, `${id}/${randomUUID()}.jpg`)).ok).toBe(false);
    expect(await coverOf(id)).toBe(first);
  });
  it('cannot set a cover on a private crew', async () => {
    const id = await crew(false);
    expect((await setCover(id, key!, `${id}/${randomUUID()}.jpg`)).ok).toBe(false);
    expect(await coverOf(id)).toBeNull();
  });
  it('rejects a path outside the crew folder', async () => {
    const id = await crew(true);
    expect((await setCover(id, key!, `${randomUUID()}/${randomUUID()}.jpg`)).ok).toBe(false);
    expect(await coverOf(id)).toBeNull();
  });
  it('owner can still set, replace and clear on a private crew', async () => {
    const id = await crew(false), a = `${id}/${randomUUID()}.jpg`, b = `${id}/${randomUUID()}.jpg`;
    expect((await setCover(id, owner.token, a)).ok).toBe(true);
    expect((await setCover(id, owner.token, b)).ok).toBe(true);
    expect(await coverOf(id)).toBe(b);
    expect((await request(`/rest/v1/groups?id=eq.${id}`, owner.token, 'PATCH', { cover_path: null })).ok).toBe(true);
    expect(await coverOf(id)).toBeNull();
  });
});
