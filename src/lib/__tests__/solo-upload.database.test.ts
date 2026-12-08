import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = 'http://127.0.0.1:8001';
const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
type Account = { id: string; token: string };
const accounts: Account[] = [];
const paths: string[] = [];
async function call(path: string, token: string, method = 'GET', body?: unknown) {
  if (!key) throw new Error('Draft admin key missing');
  return fetch(base + path, { method, headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}
async function admin(path: string, method = 'GET', body?: unknown) {
  if (!key) throw new Error('Draft admin key missing');
  const response = await call(path, key, method, body);
  if (!response.ok) {
    const problem = await response.json() as { message?: string };
    throw new Error(`Draft setup failed: ${response.status} ${problem.message ?? ''}`);
  }
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
async function account(): Promise<Account> {
  const email = `${randomUUID()}@example.com`, password = randomUUID();
  const user = await admin('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true });
  const result: Account = { id: user.id, token: '' };
  accounts.push(result);
  const session = await admin('/auth/v1/token?grant_type=password', 'POST', { email, password });
  result.token = session.access_token;
  await admin(`/rest/v1/profiles?id=eq.${result.id}`, 'PATCH', { app_version: 'new', new_version_enabled: true, is_private: true });
  return result;
}
async function upload(path: string, token: string) {
  if (!key) throw new Error('Draft admin key missing');
  return fetch(`${base}/storage/v1/object/chat-photos/${path}`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'video/webm' }, body: new Uint8Array([1, 2, 3]) });
}
const sign = (path: string, token: string) => call(`/storage/v1/object/sign/chat-photos/${path}`, token, 'POST', { expiresIn: 60 });

describe.skipIf(!key)('Draft solo upload privacy', () => {
  let owner: Account, follower: Account, path: string, checkInId: string;
  beforeAll(async () => {
    owner = await account(); follower = await account();
    path = `${owner.id}/solo/${randomUUID()}.webm`; paths.push(path, `${path}.poster.jpg`);
  });
  afterAll(async () => {
    if (paths.length) await admin('/storage/v1/object/chat-photos', 'DELETE', { prefixes: paths });
    for (const account of accounts) {
      await admin(`/rest/v1/daily_posts?user_id=eq.${account.id}`, 'DELETE');
      await admin(`/rest/v1/check_ins?user_id=eq.${account.id}`, 'DELETE');
      await admin(`/auth/v1/admin/users/${account.id}`, 'DELETE');
    }
  });
  it('allows the owner to upload and sign their solo video', async () => {
    expect((await upload(path, owner.token)).ok).toBe(true);
    expect((await sign(path, owner.token)).ok).toBe(true);
  });
  it('rejects uploads into someone else’s solo folder', async () => {
    expect((await upload(`${owner.id}/solo/forbidden.webm`, follower.token)).ok).toBe(false);
  });
  it('denies an accepted follower while sharing is off', async () => {
    await admin('/rest/v1/follows', 'POST', { follower_id: follower.id, following_id: owner.id, status: 'accepted', accepted_at: new Date().toISOString() });
    const response = await call('/rest/v1/rpc/post_solo_check_in_attempt', owner.token, 'POST', { _attempt: randomUUID(), _date: new Date().toISOString().slice(0, 10), _note: 'Privacy test', _photo: path, _mood: null, _activity: null, _share: false, _meal: null });
    expect(response.ok).toBe(true);
    const rows = await response.json() as { check_in_id: string }[];
    const row = rows[0]; if (!row) throw new Error('Check-in missing');
    checkInId = row.check_in_id;
    expect((await sign(path, follower.token)).ok).toBe(false);
  });
  it('permits an accepted follower only when sharing is on, including the poster', async () => {
    expect((await upload(`${path}.poster.jpg`, owner.token)).ok).toBe(true);
    await admin(`/rest/v1/check_ins?id=eq.${checkInId}`, 'PATCH', { share_with_followers: true });
    expect((await sign(path, follower.token)).ok).toBe(true);
    expect((await sign(`${path}.poster.jpg`, follower.token)).ok).toBe(true);
    const stranger = await account();
    expect((await sign(path, stranger.token)).ok).toBe(false);
    expect((await sign(`${path}.poster.jpg`, stranger.token)).ok).toBe(false);
  });
  it('denies the follower again after sharing is turned off', async () => {
    await admin(`/rest/v1/check_ins?id=eq.${checkInId}`, 'PATCH', { share_with_followers: false });
    expect((await sign(path, follower.token)).ok).toBe(false);
    expect((await sign(`${path}.poster.jpg`, follower.token)).ok).toBe(false);
  });
});