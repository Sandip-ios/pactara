import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = 'http://127.0.0.1:8001';
type Account = { id: string; token: string };
const service = () => {
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!key) throw new Error('Draft test key missing');
  return key;
};
async function request<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(`${base}${path}`, { method, headers: { apikey: service(), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (!r.ok) throw new Error(((await r.json()) as { message?: string }).message ?? `failed ${r.status}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}
const admin = <T>(path: string, method = 'GET', body?: unknown) => request<T>(path, service(), method, body);
type Row = { check_in_id: string; is_new: boolean; counted: boolean };
const today = new Date().toISOString().slice(0, 10);
const people: Account[] = []; const crews: string[] = [];
async function account(): Promise<Account> {
  const email = `${randomUUID()}@example.com`, password = randomUUID();
  const u = await admin<{ id: string }>('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true });
  const s = await request<{ access_token: string }>('/auth/v1/token?grant_type=password', service(), 'POST', { email, password });
  const a = { id: u.id, token: s.access_token }; people.push(a); return a;
}
const solo = (a: Account, attempt: string) => request<Row[]>('/rest/v1/rpc/post_solo_check_in_attempt', a.token, 'POST', {
  _attempt: attempt, _date: today, _note: 'x', _photo: 'a.mp4', _mood: null, _activity: null, _share: false, _meal: null,
});

// Draft-only: temporary accounts and a crew, removed in afterAll.
describe.skipIf(!process.env['PGHOST'] || !process.env['SUPABASE_SERVICE_ROLE_KEY'])('Solo (Just me) check-ins', () => {
  let me: Account, other: Account;
  beforeAll(async () => { me = await account(); other = await account(); });
  afterAll(async () => {
    if (crews.length) await admin(`/rest/v1/groups?id=in.(${crews.join(',')})`, 'DELETE');
    for (const p of people) await admin(`/auth/v1/admin/users/${p.id}`, 'DELETE');
  });

  it('saves once per attempt and only the first of the day counts', async () => {
    const attempt = randomUUID();
    const [first] = await solo(me, attempt);
    expect(first?.is_new && first.counted).toBe(true);
    const [retry] = await solo(me, attempt);
    expect(retry?.is_new).toBe(false);
    expect(retry?.check_in_id).toBe(first?.check_in_id);
    const [second] = await solo(me, randomUUID());
    expect(second?.is_new).toBe(true);
    expect(second?.counted).toBe(false);
  });

  it('the member sees their own solo check-in; another member does not', async () => {
    expect((await request<unknown[]>(`/rest/v1/check_ins?user_id=eq.${me.id}&group_id=is.null&select=id`, me.token)).length).toBeGreaterThan(0);
    expect((await request<unknown[]>(`/rest/v1/check_ins?user_id=eq.${me.id}&select=id`, other.token)).length).toBe(0);
  });

  it('is refused once the member is in an active crew', async () => {
    const [group] = await admin<{ id: string }[]>('/rest/v1/groups', 'POST', { name: 'Solo test crew', owner_id: other.id });
    if (!group) throw new Error('Crew was not created');
    const g = group.id;
    crews.push(g);
    await admin('/rest/v1/group_members', 'POST', [{ group_id: g, user_id: other.id }]);
    await expect(solo(other, randomUUID())).rejects.toThrow();
  });

  it('allows solo when the only crew has a finished pact but has not ended', async () => {
    const g = crews[0];
    if (!g) throw new Error('Missing test crew');
    await admin(`/rest/v1/groups?id=eq.${g}`, 'PATCH', { start_date: '2026-01-01', duration_days: 30 });
    const [posted] = await solo(other, randomUUID());
    expect(posted?.is_new).toBe(true);
    const [crew] = await admin<{ ended_at: string | null }[]>(`/rest/v1/groups?id=eq.${g}&select=ended_at`);
    expect(crew?.ended_at).toBeNull();
  });
});
