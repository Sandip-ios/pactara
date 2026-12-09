import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = 'http://127.0.0.1:8001';
const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
type Account = { id: string; token: string };
const accounts: Account[] = [];
const groups: string[] = [];
async function call(path: string, token: string, method = 'GET', body?: unknown) {
  if (!key) throw new Error('Draft admin key missing');
  return fetch(base + path, { method, headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
async function admin(path: string, method = 'GET', body?: unknown) {
  const response = await call(path, key!, method, body);
  if (!response.ok) throw new Error(`Draft setup failed: ${response.status} ${await response.text()}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
async function account(): Promise<Account> {
  const email = `${randomUUID()}@example.com`, password = randomUUID();
  const user = await admin('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true });
  const result: Account = { id: user.id, token: '' };
  accounts.push(result);
  result.token = (await admin('/auth/v1/token?grant_type=password', 'POST', { email, password })).access_token;
  await admin(`/rest/v1/profiles?id=eq.${result.id}`, 'PATCH', { app_version: 'new', new_version_enabled: true, is_private: true });
  return result;
}
const today = new Date().toISOString().slice(0, 10);
async function readPost(id: string, who: Account) {
  const rows = await (await call(`/rest/v1/daily_posts?id=eq.${id}&select=id`, who.token)).json() as unknown[];
  return rows.length === 1;
}
const comment = (postId: string, who: Account) => call('/rest/v1/post_comments', who.token, 'POST', { post_id: postId, user_id: who.id, body: 'Nice one' });
const react = (postId: string, who: Account) => call('/rest/v1/post_reactions', who.token, 'POST', { post_id: postId, user_id: who.id, emoji: '🔥' });
const follow = (a: Account, b: Account) => admin('/rest/v1/follows', 'POST', { follower_id: a.id, following_id: b.id, status: 'accepted', accepted_at: new Date().toISOString() });

describe.skipIf(!key)('Solo check-in interactions', () => {
  let author: Account, follower: Account, stranger: Account, blocked: Account, soloPost: string;
  beforeAll(async () => {
    [author, follower, stranger, blocked] = [await account(), await account(), await account(), await account()];
    await follow(follower, author); await follow(blocked, author);
    const response = await call('/rest/v1/rpc/post_solo_check_in_attempt', author.token, 'POST', { _attempt: randomUUID(), _date: today, _note: 'Solo', _photo: null, _mood: null, _activity: null, _share: true, _meal: null });
    if (!response.ok) throw new Error(await response.text());
    const [post] = await admin(`/rest/v1/daily_posts?user_id=eq.${author.id}&group_id=is.null&select=id`) as { id: string }[];
    soloPost = post!.id;
    await admin('/rest/v1/user_blocks', 'POST', { blocker_id: author.id, blocked_id: blocked.id });
  });
  afterAll(async () => {
    for (const g of groups) await admin(`/rest/v1/groups?id=eq.${g}`, 'DELETE');
    for (const a of accounts) {
      await admin(`/rest/v1/daily_posts?user_id=eq.${a.id}`, 'DELETE');
      await admin(`/rest/v1/check_ins?user_id=eq.${a.id}`, 'DELETE');
      await admin(`/auth/v1/admin/users/${a.id}`, 'DELETE');
    }
  });
  it('lets an accepted follower read, cheer and comment on a shared solo check-in', async () => {
    expect(await readPost(soloPost, follower)).toBe(true);
    expect((await react(soloPost, follower)).ok).toBe(true);
    const res = await comment(soloPost, follower);
    expect(res.ok).toBe(true);
    const [c] = await res.json() as { id: string }[];
    expect((await call('/rest/v1/comment_likes', author.token, 'POST', { comment_id: c!.id, user_id: author.id })).ok).toBe(true);
    const reply = await call('/rest/v1/post_comments', author.token, 'POST', { post_id: soloPost, user_id: author.id, body: 'Thanks', parent_comment_id: c!.id });
    expect(reply.ok).toBe(true);
  });
  it('hides it from the follower once sharing is off', async () => {
    await admin(`/rest/v1/check_ins?user_id=eq.${author.id}`, 'PATCH', { share_with_followers: false });
    expect(await readPost(soloPost, follower)).toBe(false);
    expect((await comment(soloPost, follower)).ok).toBe(false);
    await admin(`/rest/v1/check_ins?user_id=eq.${author.id}`, 'PATCH', { share_with_followers: true });
  });
  it('refuses a blocked follower', async () => {
    expect(await readPost(soloPost, blocked)).toBe(false);
    expect((await comment(soloPost, blocked)).ok).toBe(false);
    expect((await react(soloPost, blocked)).ok).toBe(false);
  });
  it('refuses a stranger who does not follow the author', async () => {
    expect(await readPost(soloPost, stranger)).toBe(false);
    expect((await comment(soloPost, stranger)).ok).toBe(false);
    expect((await react(soloPost, stranger)).ok).toBe(false);
  });
  it('keeps crew posts members-only and closes them when the crew ends', async () => {
    const [group] = await admin('/rest/v1/groups', 'POST', { name: 'Test crew', owner_id: author.id }) as { id: string }[];
    groups.push(group!.id);
    for (const a of [author, stranger]) await admin('/rest/v1/group_members', 'POST', { group_id: group!.id, user_id: a.id });
    const [check] = await admin('/rest/v1/check_ins', 'POST', { user_id: author.id, group_id: group!.id, checkin_date: today }) as { id: string }[];
    const existing = await admin(`/rest/v1/daily_posts?user_id=eq.${author.id}&group_id=eq.${group!.id}&select=id`) as { id: string }[];
    const crewPost = existing[0]?.id ?? (await admin('/rest/v1/daily_posts', 'POST', { user_id: author.id, group_id: group!.id, local_date: today, check_in_id: check!.id }))[0].id;
    expect(await readPost(crewPost, stranger)).toBe(true);
    expect((await comment(crewPost, stranger)).ok).toBe(true);
    expect(await readPost(crewPost, follower)).toBe(false);
    expect((await comment(crewPost, follower)).ok).toBe(false);
    await admin(`/rest/v1/groups?id=eq.${group!.id}`, 'PATCH', { ended_at: new Date().toISOString() });
    expect(await readPost(crewPost, stranger)).toBe(false);
    expect((await comment(crewPost, stranger)).ok).toBe(false);
    expect(await readPost(crewPost, author)).toBe(true);
    expect(await readPost(soloPost, follower)).toBe(true);
  });
  it('lets a non-follower who sees it in For You read, cheer and comment', async () => {
    await admin(`/rest/v1/profiles?id=eq.${author.id}`, 'PATCH', { is_private: false, birthday: '1990-01-01' });
    const viewer = await account();
    expect(await readPost(soloPost, viewer)).toBe(true);
    expect((await react(soloPost, viewer)).ok).toBe(true);
    expect((await comment(soloPost, viewer)).ok).toBe(true);
    expect(await readPost(soloPost, blocked)).toBe(false);
    expect((await comment(soloPost, blocked)).ok).toBe(false);
    await admin(`/rest/v1/profiles?id=eq.${author.id}`, 'PATCH', { is_private: true });
    expect(await readPost(soloPost, viewer)).toBe(false);
    expect((await comment(soloPost, viewer)).ok).toBe(false);
    const teenBirthday = new Date(Date.now() - 16 * 365 * 864e5).toISOString().slice(0, 10);
    await admin(`/rest/v1/profiles?id=eq.${author.id}`, 'PATCH', { is_private: false, birthday: teenBirthday });
    expect(await readPost(soloPost, viewer)).toBe(false);
    expect((await react(soloPost, viewer)).ok).toBe(false);
    await admin(`/rest/v1/profiles?id=eq.${author.id}`, 'PATCH', { is_private: false, birthday: '1990-01-01' });
    expect(await readPost(soloPost, viewer)).toBe(true);
    await admin(`/rest/v1/check_ins?user_id=eq.${author.id}&group_id=is.null`, 'PATCH', { share_with_followers: false });
    expect(await readPost(soloPost, viewer)).toBe(false);
    expect((await comment(soloPost, viewer)).ok).toBe(false);
    await admin(`/rest/v1/profiles?id=eq.${author.id}`, 'PATCH', { is_private: true });
  });
});
