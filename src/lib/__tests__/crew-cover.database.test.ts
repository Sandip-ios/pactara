import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
const base = 'http://127.0.0.1:8001';
const accounts: { id: string; token: string }[] = [];
let groupId = '', path = '';
async function request(route: string, token: string, method = 'GET', body?: unknown) {
  if (!key) throw new Error('Draft credentials missing');
  return fetch(base + route, { method, headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
async function admin(route: string, method = 'GET', body?: unknown) {
  if (!key) throw new Error('Draft credentials missing');
  const r = await request(route, key, method, body);
  if (!r.ok) throw new Error(`Draft setup failed: ${r.status}`);
  const text = await r.text(); return text ? JSON.parse(text) : null;
}
async function upload(token: string, destination: string) {
  if (!key) throw new Error('Draft credentials missing');
  return fetch(`${base}/storage/v1/object/crew-covers/${destination}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'image/jpeg' }, body: new Uint8Array([255,216,255,217]) });
}
describe.skipIf(!key)('private owner-only crew covers', () => {
  beforeAll(async () => {
    for (let i=0;i<2;i++) {
      const email = `${randomUUID()}@example.com`, password = randomUUID();
      const user = await admin('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true });
      const account = { id: user.id as string, token: '' }; accounts.push(account);
      account.token = (await admin('/auth/v1/token?grant_type=password', 'POST', { email, password })).access_token as string;
    }
    const owner = accounts[0]; if (!owner) throw new Error('Missing test owner');
    groupId = (await admin('/rest/v1/groups', 'POST', { name: 'Temporary cover rules', owner_id: owner.id }))[0].id as string;
    await admin('/rest/v1/group_members', 'POST', accounts.map(a => ({ group_id: groupId, user_id: a.id })));
    path = `${groupId}/${randomUUID()}.jpg`;
  });
  afterAll(async () => {
    if (path) await admin('/storage/v1/object/crew-covers', 'DELETE', { prefixes: [path] });
    if (groupId) await admin(`/rest/v1/groups?id=eq.${groupId}`, 'DELETE');
    for (const account of accounts) await admin(`/auth/v1/admin/users/${account.id}`, 'DELETE');
  });
  it('stores a cover through privileged server storage without exposing reads', async () => { if (!key) throw new Error('Missing server credentials'); expect((await upload(key, path)).ok).toBe(true); });
  it('refuses a member uploading into the owner folder', async () => { const member = accounts[1]; if (!member) throw new Error('Missing member'); expect((await upload(member.token, `${groupId}/${randomUUID()}.jpg`)).ok).toBe(false); });
  it('refuses owner upload into another crew folder', async () => { const owner = accounts[0]; if (!owner) throw new Error('Missing owner'); expect((await upload(owner.token, `${randomUUID()}/${randomUUID()}.jpg`)).ok).toBe(false); });
  it('allows only the current owner to set and clear the cover field', async () => {
    const owner = accounts[0], member = accounts[1]; if (!owner || !member) throw new Error('Missing accounts');
    expect((await request(`/rest/v1/groups?id=eq.${groupId}`, owner.token, 'PATCH', { cover_path: path })).ok).toBe(true);
    await request(`/rest/v1/groups?id=eq.${groupId}`, member.token, 'PATCH', { cover_path: null });
    expect((await admin(`/rest/v1/groups?id=eq.${groupId}&select=cover_path`))[0].cover_path).toBe(path);
    expect((await request(`/rest/v1/groups?id=eq.${groupId}`, owner.token, 'PATCH', { cover_path: null })).ok).toBe(true);
  });
  it('nobody signs storage directly, including the owner', async () => {
    for (const account of accounts) expect((await request(`/storage/v1/object/sign/crew-covers/${path}`, account.token, 'POST', { expiresIn:60 })).ok).toBe(false);
  });
});
