import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = 'http://127.0.0.1:8001';
type Account = { id: string; token: string };
const service = () => process.env['SUPABASE_SERVICE_ROLE_KEY']!;
async function request<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(`${base}${path}`, { method, headers: { apikey: service(), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (!r.ok) throw new Error(((await r.json()) as { message?: string }).message ?? `failed ${r.status}`);
  const t = await r.text();
  return (t ? JSON.parse(t) : null) as T;
}
const admin = <T>(path: string, method = 'GET', body?: unknown) => request<T>(path, service(), method, body);
type Row = { check_in_id: string; crew_id: string; is_new: boolean; counted: boolean };
let me: Account; const crews: string[] = [];
const today = new Date().toISOString().slice(0, 10);
const post = (attempt: string, groups: string[]) => request<Row[]>('/rest/v1/rpc/post_check_in_attempt', me.token, 'POST', {
  _attempt: attempt, _groups: groups, _date: today, _note: 'x', _photo: 'a.mp4', _mood: null, _activity: null, _share: false, _meal: null,
});
const countIn = async (g: string) => (await admin<unknown[]>(`/rest/v1/check_ins?user_id=eq.${me.id}&group_id=eq.${g}&select=id`)).length;

// Draft-only: a temporary account and crews, removed in afterAll.
describe.skipIf(!process.env['PGHOST'] || !process.env['SUPABASE_SERVICE_ROLE_KEY'])('Multi-crew check-in attempts', () => {
  beforeAll(async () => {
    const email = `${randomUUID()}@example.com`, password = randomUUID();
    const u = await admin<{ id: string }>('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true });
    const s = await request<{ access_token: string }>('/auth/v1/token?grant_type=password', service(), 'POST', { email, password });
    me = { id: u.id, token: s.access_token };
    for (const n of [1, 2, 3]) crews.push((await admin<{ id: string }[]>('/rest/v1/groups', 'POST', { name: `Attempt crew ${n}`, owner_id: me.id }))[0]!.id);
    await admin('/rest/v1/group_members', 'POST', crews.map((g) => ({ group_id: g, user_id: me.id })));
  });
  afterAll(async () => {
    if (crews.length) await admin(`/rest/v1/groups?id=in.(${crews.join(',')})`, 'DELETE');
    if (me) await admin(`/auth/v1/admin/users/${me.id}`, 'DELETE');
  });

  it('a retry with the same attempt adds no rows and adds only missing crews', async () => {
    const attempt = randomUUID();
    const first = await post(attempt, crews.slice(0, 2));
    expect(first.every((r) => r.is_new && r.counted)).toBe(true);
    const retry = await post(attempt, crews);
    expect(retry.filter((r) => r.is_new).map((r) => r.crew_id)).toEqual([crews[2]]);
    expect(retry.find((r) => r.crew_id === crews[0])!.check_in_id).toBe(first[0]!.check_in_id);
    for (const g of crews) expect(await countIn(g)).toBe(1);
  });

  it('a real second check-in (new attempt) still posts, not counted', async () => {
    const rows = await post(randomUUID(), [crews[0]!]);
    expect(rows[0]).toMatchObject({ is_new: true, counted: false });
    expect(await countIn(crews[0]!)).toBe(2);
    const again = await post(randomUUID(), [crews[0]!]);
    expect(again[0]!.counted).toBe(false);
  });
});
