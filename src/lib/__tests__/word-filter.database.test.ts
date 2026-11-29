import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = 'http://127.0.0.1:8001';
const BAD = 'you are a f4ggot';
function key() { const k = process.env['SUPABASE_SERVICE_ROLE_KEY']; if (!k) throw new Error('Draft credentials missing'); return k; }
async function call(path: string, token: string, method = 'GET', body?: unknown, prefer = 'return=representation') {
  const r = await fetch(base + path, { method, headers: { apikey: key(), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: prefer }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await r.text();
  return { ok: r.ok, json: text ? JSON.parse(text) : null } as { ok: boolean; json: any };
}
async function admin<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await call(path, key(), method, body);
  if (!r.ok) throw new Error('Draft request failed: ' + JSON.stringify(r.json));
  return r.json as T;
}
let user = ''; let token = ''; let crew = ''; let dailyPost = ''; let socialPost = '';

describe.skipIf(!process.env['PGHOST'] || !process.env['SUPABASE_SERVICE_ROLE_KEY'])('word filter write paths', () => {
  beforeAll(async () => {
    const email = `${randomUUID()}@example.com`; const password = randomUUID();
    user = (await admin('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true })).id;
    token = (await admin('/auth/v1/token?grant_type=password', 'POST', { email, password })).access_token;
    crew = (await admin('/rest/v1/groups', 'POST', { name: 'Temporary filter QA', owner_id: user }))[0].id;
    await admin('/rest/v1/group_members', 'POST', { group_id: crew, user_id: user });
    dailyPost = (await admin('/rest/v1/daily_posts', 'POST', { user_id: user, group_id: crew, local_date: '2026-01-01' }))[0].id;
    socialPost = (await admin('/rest/v1/social_posts', 'POST', { user_id: user, status: 'live', audience: 'everyone' }))[0].id;
  });
  afterAll(async () => {
    if (socialPost) await admin('/rest/v1/social_posts?id=eq.' + socialPost, 'DELETE');
    for (const t of ['meals', 'workouts', 'shared_workouts']) await admin(`/rest/v1/${t}?${t === 'shared_workouts' ? 'owner_id' : 'user_id'}=eq.${user}`, 'DELETE');
    if (crew) await admin('/rest/v1/groups?id=eq.' + crew, 'DELETE');
    if (user) { await admin('/rest/v1/subscriptions?user_id=eq.' + user, 'DELETE'); await admin('/auth/v1/admin/users/' + user, 'DELETE'); }
  });

  const cases: [string, string, () => Record<string, unknown>, string][] = [
    ['new feed comment', 'social_post_comments', () => ({ post_id: socialPost, user_id: user }), 'body'],
    ['classic comment', 'post_comments', () => ({ post_id: dailyPost, user_id: user }), 'body'],
    ['post caption', 'social_posts', () => ({ user_id: user, status: 'live', audience: 'everyone' }), 'caption'],
    ['check-in note', 'check_ins', () => ({ user_id: user, group_id: crew }), 'note'],
    ['daily thought', 'daily_thoughts', () => ({ user_id: user, group_id: crew, local_date: `2026-02-0${Math.floor(Math.random() * 9) + 1}` }), 'text'],
    ['crew chat', 'group_messages', () => ({ group_id: crew, user_id: user }), 'body'],
    ['crew name', 'groups', () => ({ owner_id: user }), 'name'],
    ['saved workout name', 'workouts', () => ({ user_id: user }), 'name'],
    ['shared workout name', 'shared_workouts', () => ({ owner_id: user, code: randomUUID().slice(0, 8) }), 'name'],
    ['meal name', 'meals', () => ({ user_id: user, snapshot: {} }), 'name'],
  ];

  it.each(cases)('%s rejects a blocked term and accepts clean text', async (_label, table, row, col) => {
    const bad = await call(`/rest/v1/${table}`, key(), 'POST', { ...row(), [col]: BAD });
    expect(bad.ok).toBe(false);
    expect(bad.json.details).toBe('PACTARA_BLOCKED_WORDS'); expect(bad.json.message).toBe("Some words here aren't allowed on Pactara. Edit it and try again.");
    const good = await call(`/rest/v1/${table}`, key(), 'POST', { ...row(), [col]: 'Great session, damn that hurt' });
    expect(good.ok).toBe(true);
    if (table === 'groups') await admin('/rest/v1/groups?id=eq.' + good.json[0].id, 'DELETE');
  });

  it.each(['name', 'username', 'bio'])('profile %s update by the member is filtered', async (col) => {
    const bad = await call('/rest/v1/profiles?id=eq.' + user, token, 'PATCH', { [col]: col === 'username' ? 'n1gg3r' : BAD }, 'return=minimal');
    expect(bad.json.details).toBe('PACTARA_BLOCKED_WORDS'); expect(bad.json.message).toBe("Some words here aren't allowed on Pactara. Edit it and try again.");
    const good = await call('/rest/v1/profiles?id=eq.' + user, token, 'PATCH', { [col]: col === 'username' ? 'clean_' + randomUUID().slice(0, 6) : 'Lifting, damn it' }, 'return=minimal');
    expect(good.ok).toBe(true);
  });

  it('crew description and personal goal are filtered', async () => {
    expect((await call('/rest/v1/groups?id=eq.' + crew, key(), 'PATCH', { about: BAD })).json.details).toBe('PACTARA_BLOCKED_WORDS');
    expect((await call('/rest/v1/groups?id=eq.' + crew, key(), 'PATCH', { about: 'We lift' })).ok).toBe(true);
    expect((await call(`/rest/v1/group_members?group_id=eq.${crew}&user_id=eq.${user}`, key(), 'PATCH', { personal_goal: 'kys' })).json.details).toBe('PACTARA_BLOCKED_WORDS');
    expect((await call(`/rest/v1/group_members?group_id=eq.${crew}&user_id=eq.${user}`, key(), 'PATCH', { personal_goal: '4 runs a week' })).ok).toBe(true);
  });
});
