import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const base = 'http://127.0.0.1:8001';
const users: string[] = [];
let viewer = ''; let author = ''; let group = ''; let post = ''; let comment = '';
const key = () => { const k = process.env['SUPABASE_SERVICE_ROLE_KEY']; if (!k) throw Error('Draft credential missing'); return k; };
async function req<T>(path: string, method = 'GET', body?: unknown, token = key()): Promise<T> {
  const res = await fetch(base + path, { method, headers: { apikey: key(), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (!res.ok) throw Error('Draft request failed: ' + res.status);
  const text = await res.text(); return (text ? JSON.parse(text) : null) as T;
}
async function insert(table: string, body: object) { const rows = await req<{ id: string }[]>('/rest/v1/' + table, 'POST', body); if (!rows[0]) throw Error('Fixture missing'); return rows[0].id; }
async function report(type: string, id: string | null, crew: string | null = group) {
  return insert('content_reports', { reporter_id: viewer, reported_user_id: author, target_type: type, target_id: id, group_id: crew, reason: 'harassment' });
}
const review = (id: string, action = 'remove_content', token = key()) => req('/rest/v1/rpc/review_content_report', 'POST', { _id: id, _action: action }, token);
describe.skipIf(!process.env['PGHOST'] || !process.env['SUPABASE_SERVICE_ROLE_KEY'])('real report review and insert alerts', () => {
  beforeAll(async () => {
    for (let i = 0; i < 2; i++) {
      const u = await req<{ id: string }>('/auth/v1/admin/users', 'POST', { email: randomUUID() + '@example.com', email_confirm: true });
      users.push(u.id);
      await req('/rest/v1/profiles?id=eq.' + u.id, 'PATCH', { name: 'Temporary report QA', birthday: '1990-01-01', is_private: false, app_version: 'new', new_version_enabled: true });
    }
    viewer = users[0] ?? ''; author = users[1] ?? '';
    group = await insert('groups', { name: 'Temporary report review', owner_id: viewer });
    await req('/rest/v1/group_members', 'POST', [{ group_id: group, user_id: viewer }, { group_id: group, user_id: author }]);
    post = await insert('social_posts', { user_id: author, caption: 'Temporary caption', status: 'live', audience: 'everyone' });
    comment = await insert('social_post_comments', { post_id: post, user_id: author, body: 'Temporary comment' });
  });
  afterAll(async () => {
    for (const id of users) await req('/rest/v1/content_reports?or=(reporter_id.eq.' + id + ',reported_user_id.eq.' + id + ')', 'DELETE');
    if (group) await req('/rest/v1/groups?id=eq.' + group, 'DELETE');
    for (const id of users) { await req('/rest/v1/subscriptions?user_id=eq.' + id, 'DELETE'); await req('/auth/v1/admin/users/' + id, 'DELETE'); }
    expect(await req<unknown[]>('/rest/v1/profiles?id=in.(' + users.join(',') + ')')).toEqual([]);
    vi.unstubAllEnvs();
  });
  it('an inserted social comment has an alert and can be removed independently', async () => {
    const id = await report('comment', comment, null);
    const alerts = await req<{ request_id: number }[]>('/rest/v1/report_alert_deliveries?report_id=eq.' + id + '&select=request_id');
    expect(alerts).toHaveLength(1); expect(alerts[0]?.request_id).toBeGreaterThan(0);
    await review(id);
    expect(await req<unknown[]>('/rest/v1/social_post_comments?id=eq.' + comment)).toEqual([]);
    expect(await req<unknown[]>('/rest/v1/social_posts?id=eq.' + post)).toHaveLength(1);
  });
  it('removes a social post and its items/comments, retaining the reviewed report', async () => {
    await insert('social_post_items', { post_id: post, position: 0, kind: 'photo', path: author + '/temporary.jpg' });
    await insert('social_post_comments', { post_id: post, user_id: author, body: 'Temporary cascading comment' });
    const id = await report('post', post, null);
    await review(id); await review(id);
    expect(await req<unknown[]>('/rest/v1/social_posts?id=eq.' + post)).toEqual([]);
    expect(await req<unknown[]>('/rest/v1/social_post_items?post_id=eq.' + post)).toEqual([]);
    expect(await req<unknown[]>('/rest/v1/social_post_comments?post_id=eq.' + post)).toEqual([]);
    expect((await req<{ status: string }[]>('/rest/v1/content_reports?id=eq.' + id))[0]?.status).toBe('removed');
  });
  it('retains a successful report when push and email are unavailable; rejects forged alerts', async () => {
    const id = await report('user', null, null);
    const delivery = await req<{ token: string }[]>('/rest/v1/report_alert_deliveries?report_id=eq.' + id + '&select=token');
    vi.stubEnv('SUPABASE_URL', base); vi.stubEnv('REPORT_ALERT_USER_ID', '');
    const { handleReportAlert } = await import('../report-alert.server');
    const request = (token: string) => new Request(base + '/api/public/hooks/report-alert', { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ reportId: id }) });
    expect((await handleReportAlert(request(randomUUID()))).status).toBe(401);
    const token = delivery[0]?.token; if (!token) throw Error('Missing event credential');
    expect((await handleReportAlert(request(token))).status).toBe(200);
    expect((await req<{ status: string }[]>('/rest/v1/content_reports?id=eq.' + id))[0]?.status).toBe('open');
    const statuses = await req<{ push_status: string; email_status: string }[]>('/rest/v1/report_alert_deliveries?report_id=eq.' + id + '&select=push_status,email_status');
    expect(statuses[0]).toEqual({ push_status: 'failed', email_status: 'failed' });
    await review(id, 'dismiss');
  });
  for (const table of ['check_ins', 'daily_thoughts', 'daily_posts'] as const) it('removes reported classic content from ' + table, async () => {
    const date = table === 'check_ins' ? '2026-11-20' : table === 'daily_thoughts' ? '2026-11-21' : '2026-11-22';
    const target = await insert(table, { user_id: author, group_id: group, ...(table === 'check_ins' ? { checkin_date: date, note: 'Temporary check-in' } : { local_date: date, ...(table === 'daily_thoughts' ? { text: 'Temporary update' } : {}) }) });
    const id = await report('post', target); await review(id);
    expect(await req<unknown[]>('/rest/v1/' + table + '?id=eq.' + target)).toEqual([]);
  });
  it('removes a classic comment', async () => {
    const day = await insert('daily_posts', { user_id: author, group_id: group, local_date: '2026-11-23' });
    const target = await insert('post_comments', { post_id: day, user_id: author, body: 'Temporary classic comment' });
    await review(await report('comment', target));
    expect(await req<unknown[]>('/rest/v1/post_comments?id=eq.' + target)).toEqual([]);
  });
  it('person reports cannot remove content or a crewless member, but can dismiss', async () => {
    const id = await report('user', null, null);
    await expect(review(id)).rejects.toThrow(); await expect(review(id, 'remove_member')).rejects.toThrow();
    await review(id, 'dismiss');
    expect((await req<{ status: string }[]>('/rest/v1/content_reports?id=eq.' + id))[0]?.status).toBe('dismissed');
  });
  it('removes an actual reported member from a shared crew and preserves departure history', async () => {
    const id = await report('user', null); await review(id, 'remove_member');
    expect(await req<unknown[]>('/rest/v1/group_members?group_id=eq.' + group + '&user_id=eq.' + author)).toEqual([]);
    expect(await req<unknown[]>('/rest/v1/group_member_departures?group_id=eq.' + group + '&user_id=eq.' + author)).toHaveLength(1);
  });
});
