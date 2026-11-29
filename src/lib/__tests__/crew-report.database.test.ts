import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = 'http://127.0.0.1:8001';
type Account = { id: string; token: string };
const accounts: Account[] = [];
const crews: string[] = [];
function key() { const k = process.env['SUPABASE_SERVICE_ROLE_KEY']; if (!k) throw new Error('Draft credentials missing'); return k; }
async function request<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(base + path, { method, headers: { apikey: key(), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await response.text();
  if (!response.ok) throw new Error('Draft request failed: ' + response.status);
  return (text ? JSON.parse(text) : null) as T;
}
const admin = <T>(path: string, method = 'GET', body?: unknown) => request<T>(path, key(), method, body);
const acct = (i: number) => { const a = accounts[i]; if (!a) throw new Error('Missing account'); return a; };
const report = (who: Account, crew: string) => request('/rest/v1/rpc/report_crew', who.token, 'POST', { _id: crew, _reason: 'spam_or_fake', _details: '' });
const saved = (who: Account, crew: string) => admin<{ target_type: string; reported_user_id: string; group_id: string }[]>(`/rest/v1/content_reports?reporter_id=eq.${who.id}&target_id=eq.${crew}`);

describe.skipIf(!process.env['PGHOST'] || !process.env['SUPABASE_SERVICE_ROLE_KEY'])('crew reports', () => {
  let open = ''; let hidden = '';
  beforeAll(async () => {
    // 0 owner, 1 member, 2 outsider
    for (let i = 0; i < 3; i++) {
      const email = `${randomUUID()}@example.com`; const password = randomUUID();
      const user = await admin<{ id: string }>('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true });
      await admin('/rest/v1/profiles?id=eq.' + user.id, 'PATCH', { name: 'Temporary crew report QA', birthday: '1990-01-01', app_version: 'new', new_version_enabled: true });
      const session = await request<{ access_token: string }>('/auth/v1/token?grant_type=password', key(), 'POST', { email, password });
      accounts.push({ id: user.id, token: session.access_token });
    }
    open = (await admin<{ id: string }[]>('/rest/v1/groups', 'POST', { name: 'Temporary open crew', owner_id: acct(0).id, discoverable: true }))[0]!.id;
    hidden = (await admin<{ id: string }[]>('/rest/v1/groups', 'POST', { name: 'Temporary private crew', owner_id: acct(0).id, discoverable: false }))[0]!.id;
    crews.push(open, hidden);
    await admin('/rest/v1/group_members', 'POST', [{ group_id: open, user_id: acct(0).id }, { group_id: hidden, user_id: acct(0).id }, { group_id: hidden, user_id: acct(1).id }]);
  });
  afterAll(async () => {
    for (const a of accounts) await admin(`/rest/v1/content_reports?or=(reporter_id.eq.${a.id},reported_user_id.eq.${a.id})`, 'DELETE');
    for (const c of crews) await admin('/rest/v1/groups?id=eq.' + c, 'DELETE');
    for (const a of accounts) { await admin('/rest/v1/subscriptions?user_id=eq.' + a.id, 'DELETE'); await admin('/auth/v1/admin/users/' + a.id, 'DELETE'); }
  });

  it('a non-member can report a discoverable crew', async () => {
    await report(acct(2), open);
    expect(await saved(acct(2), open)).toEqual([expect.objectContaining({ target_type: 'crew', reported_user_id: acct(0).id, group_id: open })]);
  });
  it('a member can report their crew', async () => {
    await report(acct(1), hidden);
    expect(await saved(acct(1), hidden)).toHaveLength(1);
  });
  it("the owner can't report their own crew", async () => {
    await expect(report(acct(0), open)).rejects.toThrow();
    expect(await saved(acct(0), open)).toHaveLength(0);
  });
  it("someone who can't see a private crew can't report it", async () => {
    await expect(report(acct(2), hidden)).rejects.toThrow();
    expect(await saved(acct(2), hidden)).toHaveLength(0);
  });
});
