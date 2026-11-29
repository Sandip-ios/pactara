import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = 'http://127.0.0.1:8001';
function key() { const k = process.env['SUPABASE_SERVICE_ROLE_KEY']; if (!k) throw new Error('Draft credentials missing'); return k; }
async function call(path: string, token: string, method = 'GET', body?: unknown) {
  const r = await fetch(base + path, { method, headers: { apikey: key(), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await r.text();
  return { ok: r.ok, json: text ? JSON.parse(text) : null } as { ok: boolean; json: any };
}
async function admin(path: string, method = 'GET', body?: unknown) {
  const r = await call(path, key(), method, body);
  if (!r.ok) throw new Error('Draft request failed: ' + JSON.stringify(r.json));
  return r.json;
}
type Member = { id: string; token: string };
async function member(): Promise<Member> {
  const email = `${randomUUID()}@example.com`; const password = randomUUID();
  const id = (await admin('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true })).id;
  const token = (await admin('/auth/v1/token?grant_type=password', 'POST', { email, password })).access_token;
  return { id, token };
}
let owner: Member, author: Member, third: Member;
let crew = ''; let dailyPost = ''; let socialPost = '';

describe.skipIf(!process.env['PGHOST'] || !process.env['SUPABASE_SERVICE_ROLE_KEY'])('who can delete a comment', () => {
  beforeAll(async () => {
    [owner, author, third] = [await member(), await member(), await member()];
    crew = (await admin('/rest/v1/groups', 'POST', { name: 'Temporary comment QA', owner_id: owner.id }))[0].id;
    for (const m of [owner, author, third]) await admin('/rest/v1/group_members', 'POST', { group_id: crew, user_id: m.id });
    dailyPost = (await admin('/rest/v1/daily_posts', 'POST', { user_id: owner.id, group_id: crew, local_date: '2026-01-01' }))[0].id;
    socialPost = (await admin('/rest/v1/social_posts', 'POST', { user_id: owner.id, status: 'live', audience: 'crews' }))[0].id;
    await admin('/rest/v1/social_post_crews', 'POST', { post_id: socialPost, group_id: crew });
  });
  afterAll(async () => {
    if (socialPost) await admin('/rest/v1/social_posts?id=eq.' + socialPost, 'DELETE');
    if (crew) await admin('/rest/v1/groups?id=eq.' + crew, 'DELETE');
    for (const m of [owner, author, third]) if (m) { await admin('/rest/v1/subscriptions?user_id=eq.' + m.id, 'DELETE'); await admin('/auth/v1/admin/users/' + m.id, 'DELETE'); }
  });

  const tables: [string, string, () => string][] = [
    ['check-in comments', 'post_comments', () => dailyPost],
    ['post comments', 'social_post_comments', () => socialPost],
  ];
  const comment = async (table: string, postId: string, by: Member, parent?: string) =>
    (await admin(`/rest/v1/${table}`, 'POST', { post_id: postId, user_id: by.id, body: 'Nice work', ...(parent ? { parent_comment_id: parent } : {}) }))[0].id as string;
  const exists = async (table: string, id: string) => (await admin(`/rest/v1/${table}?id=eq.${id}&select=id`)).length === 1;
  const del = (table: string, id: string, by: Member) => call(`/rest/v1/${table}?id=eq.${id}`, by.token, 'DELETE');

  it.each(tables)('%s: the author can delete their own', async (_l, table, post) => {
    const id = await comment(table, post(), author);
    expect((await del(table, id, author)).json).toHaveLength(1);
    expect(await exists(table, id)).toBe(false);
  });

  it.each(tables)("%s: the owner can delete someone else's, and its replies go too", async (_l, table, post) => {
    const id = await comment(table, post(), author);
    const reply = await comment(table, post(), third, id);
    expect((await del(table, id, owner)).json).toHaveLength(1);
    expect(await exists(table, id)).toBe(false);
    expect(await exists(table, reply)).toBe(false);
  });

  it.each(tables)("%s: a third member can't delete someone else's", async (_l, table, post) => {
    const id = await comment(table, post(), author);
    const r = await del(table, id, third);
    expect(r.json ?? []).toHaveLength(0);
    expect(await exists(table, id)).toBe(true);
  });

  it('post comments: a reply works on the same post and is refused on another', async () => {
    const other = (await admin('/rest/v1/social_posts', 'POST', { user_id: owner.id, status: 'live', audience: 'crews' }))[0].id;
    await admin('/rest/v1/social_post_crews', 'POST', { post_id: other, group_id: crew });
    const parent = await comment('social_post_comments', other, author);
    const r = await call('/rest/v1/social_post_comments', third.token, 'POST', { post_id: socialPost, user_id: third.id, body: 'hi', parent_comment_id: parent });
    expect(r.ok).toBe(false);
    const top = await comment('social_post_comments', socialPost, author);
    const ok = await call('/rest/v1/social_post_comments', third.token, 'POST', { post_id: socialPost, user_id: third.id, body: 'hi', parent_comment_id: top });
    expect(ok.ok).toBe(true);
    await admin('/rest/v1/social_posts?id=eq.' + other, 'DELETE');
  });

  it('post comments: members can like, and only remove their own like', async () => {
    const id = await comment('social_post_comments', socialPost, author);
    const like = await call('/rest/v1/social_post_comment_likes', third.token, 'POST', { comment_id: id, user_id: third.id });
    expect(like.json).toMatchObject([{ comment_id: id }]);
    expect((await call('/rest/v1/social_post_comment_likes', third.token, 'POST', { comment_id: id, user_id: owner.id })).ok).toBe(false);
    expect((await call(`/rest/v1/social_post_comment_likes?comment_id=eq.${id}&user_id=eq.${third.id}`, owner.token, 'DELETE')).json ?? []).toHaveLength(0);
    expect((await call(`/rest/v1/social_post_comment_likes?comment_id=eq.${id}&user_id=eq.${third.id}`, third.token, 'DELETE')).json).toHaveLength(1);
  });
});
