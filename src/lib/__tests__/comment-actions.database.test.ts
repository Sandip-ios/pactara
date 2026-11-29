import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const base = 'http://127.0.0.1:8001';
type Account = { id: string; token: string };
const accounts: Account[] = [];
let crew = ''; let post = '';
function key() { const k = process.env['SUPABASE_SERVICE_ROLE_KEY']; if (!k) throw new Error('Draft credentials missing'); return k; }
async function request<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(base + path, { method, headers: { apikey: key(), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await response.text();
  if (!response.ok) throw new Error('Draft request failed: ' + response.status);
  return (text ? JSON.parse(text) : null) as T;
}
const admin = <T>(path: string, method = 'GET', body?: unknown) => request<T>(path, key(), method, body);
const who = () => { const [author, viewer] = accounts; if (!author || !viewer) throw new Error('Missing accounts'); return { author, viewer }; };
async function comment(user: Account, body: string) {
  const rows = await admin<{ id: string }[]>('/rest/v1/social_post_comments', 'POST', { post_id: post, user_id: user.id, body });
  return rows[0]!.id;
}

describe.skipIf(!process.env['PGHOST'] || !process.env['SUPABASE_SERVICE_ROLE_KEY'])('new-feed comment actions', () => {
  beforeAll(async () => {
    for (let i = 0; i < 3; i++) {
      const email = `${randomUUID()}@example.com`; const password = randomUUID();
      const user = await admin<{ id: string }>('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true });
      await admin('/rest/v1/profiles?id=eq.' + user.id, 'PATCH', { name: 'Temporary comment QA', birthday: '1990-01-01', is_private: false, app_version: 'new', new_version_enabled: true });
      const session = await request<{ access_token: string }>('/auth/v1/token?grant_type=password', key(), 'POST', { email, password });
      accounts.push({ id: user.id, token: session.access_token });
    }
    const { author, viewer } = who();
    crew = (await admin<{ id: string }[]>('/rest/v1/groups', 'POST', { name: 'Temporary comment QA', owner_id: author.id }))[0]!.id;
    await admin('/rest/v1/group_members', 'POST', [{ group_id: crew, user_id: author.id }, { group_id: crew, user_id: viewer.id }, { group_id: crew, user_id: accounts[2]!.id }]);
    post = (await admin<{ id: string }[]>('/rest/v1/social_posts', 'POST', { user_id: author.id, caption: 'Temporary', status: 'live', audience: 'everyone' }))[0]!.id;
    await admin('/rest/v1/social_post_crews', 'POST', { post_id: post, group_id: crew });
  });
  afterAll(async () => {
    for (const a of accounts) {
      await admin(`/rest/v1/content_reports?or=(reporter_id.eq.${a.id},reported_user_id.eq.${a.id})`, 'DELETE');
      await admin(`/rest/v1/user_blocks?or=(blocker_id.eq.${a.id},blocked_id.eq.${a.id})`, 'DELETE');
    }
    if (post) await admin('/rest/v1/social_posts?id=eq.' + post, 'DELETE');
    if (crew) await admin('/rest/v1/groups?id=eq.' + crew, 'DELETE');
    for (const a of accounts) { await admin('/rest/v1/subscriptions?user_id=eq.' + a.id, 'DELETE'); await admin('/auth/v1/admin/users/' + a.id, 'DELETE'); }
  });

  const del = (id: string, token: string) => request<unknown[]>('/rest/v1/social_post_comments?id=eq.' + id, token, 'DELETE');
  const exists = async (id: string) => (await admin<unknown[]>('/rest/v1/social_post_comments?id=eq.' + id)).length === 1;

  it('the author can delete their own comment', async () => {
    const { viewer } = who();
    const id = await comment(viewer, 'Viewer comment');
    expect(await del(id, viewer.token)).toHaveLength(1);
    expect(await exists(id)).toBe(false);
  });

  it("the post owner can delete someone else's comment on their post", async () => {
    const { author, viewer } = who();
    const id = await comment(viewer, 'Viewer comment');
    expect(await del(id, author.token)).toHaveLength(1);
    expect(await exists(id)).toBe(false);
  });

  it('a third member cannot delete a comment that is not theirs on a post that is not theirs', async () => {
    const { viewer } = who();
    const id = await comment(viewer, 'Viewer comment');
    expect(await del(id, accounts[2]!.token)).toEqual([]);
    expect(await exists(id)).toBe(true);
  });

  it("a commenter cannot delete other people's comments on someone else's post", async () => {
    const { author, viewer } = who();
    const id = await comment(author, 'Post owner comment');
    const other = await comment(accounts[2]!, 'Third member comment');
    expect(await del(id, viewer.token)).toEqual([]);
    expect(await del(other, viewer.token)).toEqual([]);
    expect(await exists(id)).toBe(true);
    expect(await exists(other)).toBe(true);
  });

  it("reports someone else's comment without a crew and can also block", async () => {
    const { author, viewer } = who();
    const id = await comment(author, 'Author comment');
    await request('/rest/v1/rpc/report_new_feed_comment', viewer.token, 'POST', { _id: id, _reason: 'harassment', _details: '', _block: true });
    const reports = await admin<{ target_type: string; group_id: string | null; reported_user_id: string }[]>(`/rest/v1/content_reports?target_id=eq.${id}&select=target_type,group_id,reported_user_id`);
    expect(reports).toEqual([{ target_type: 'comment', group_id: null, reported_user_id: author.id }]);
    expect(await admin<unknown[]>(`/rest/v1/user_blocks?blocker_id=eq.${viewer.id}&blocked_id=eq.${author.id}`)).toHaveLength(1);
  });

  it('cannot report your own comment', async () => {
    const { viewer } = who();
    const id = await comment(viewer, 'Own comment');
    await expect(request('/rest/v1/rpc/report_new_feed_comment', viewer.token, 'POST', { _id: id, _reason: 'other', _details: '', _block: false })).rejects.toThrow();
  });
});
