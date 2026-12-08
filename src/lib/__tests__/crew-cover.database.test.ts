import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@/integrations/supabase/types';
import { removeReportedCrewCover } from '../admin/crew-cover-review.server';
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
  it('service role can clear a cover but cannot install a different one', async () => {
    const owner = accounts[0]; if (!key || !owner) throw new Error('Missing credentials');
    expect((await request(`/rest/v1/groups?id=eq.${groupId}`, owner.token, 'PATCH', { cover_path: path })).ok).toBe(true);
    expect((await request(`/rest/v1/groups?id=eq.${groupId}`, key, 'PATCH', { cover_path: `${groupId}/${randomUUID()}.jpg` })).ok).toBe(false);
    expect((await request(`/rest/v1/groups?id=eq.${groupId}`, key, 'PATCH', { cover_path: null })).ok).toBe(true);
    expect((await admin(`/rest/v1/groups?id=eq.${groupId}&select=cover_path`))[0].cover_path).toBeNull();
  });
  it('report Remove content clears the cover, deletes its file and preserves the crew and owner', async () => {
    const owner = accounts[0], member = accounts[1]; if (!key || !owner || !member) throw new Error('Missing credentials');
    expect((await request(`/rest/v1/groups?id=eq.${groupId}`, owner.token, 'PATCH', { cover_path: path })).ok).toBe(true);
    const rows = await admin('/rest/v1/content_reports', 'POST', { reporter_id: member.id, reported_user_id: owner.id, target_type: 'crew', target_id: groupId, group_id: groupId, reason: 'inappropriate_media' });
    const reportId = rows[0]?.id as string | undefined; if (!reportId) throw new Error('Missing report');
    const db = createClient<Database>(base, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers); headers.set('apikey', key);
      if (key.startsWith('sb_')) headers.delete('Authorization');
      return fetch(input, { ...init, headers });
    } } });
    try {
      const denied = await request('/rest/v1/rpc/complete_crew_cover_review', member.token, 'POST', { _id: reportId, _expected_path: path });
      expect(denied.ok).toBe(false);
      const changed = await request('/rest/v1/rpc/complete_crew_cover_review', key, 'POST', { _id: reportId, _expected_path: `${groupId}/${randomUUID()}.jpg` });
      expect(changed.ok).toBe(false);
      expect((await admin(`/rest/v1/groups?id=eq.${groupId}&select=cover_path`))[0].cover_path).toBe(path);
      const storage = vi.spyOn(db.storage, 'from').mockReturnValue({ remove: async () => ({ error: { message: 'Temporary storage failure' } }) } as unknown as ReturnType<typeof db.storage.from>);
      await expect(removeReportedCrewCover(db, reportId)).rejects.toThrow("Couldn't remove the cover file");
      storage.mockRestore();
      expect((await admin(`/rest/v1/groups?id=eq.${groupId}&select=cover_path`))[0].cover_path).toBe(path);
      expect((await admin(`/rest/v1/content_reports?id=eq.${reportId}&select=status`))[0].status).toBe('open');
      await removeReportedCrewCover(db, reportId);
      await removeReportedCrewCover(db, reportId);
      expect((await admin(`/rest/v1/groups?id=eq.${groupId}&select=cover_path,owner_id`))[0]).toEqual({ cover_path: null, owner_id: owner.id });
      expect(await admin('/storage/v1/object/list/crew-covers', 'POST', { prefix: groupId, limit: 100 })).toEqual([]);
      expect((await admin(`/rest/v1/content_reports?id=eq.${reportId}&select=status`))[0].status).toBe('removed');
      expect(await admin(`/rest/v1/group_members?group_id=eq.${groupId}`)).toHaveLength(2);
    } finally { await admin(`/rest/v1/content_reports?id=eq.${reportId}`, 'DELETE'); }
  });
});
