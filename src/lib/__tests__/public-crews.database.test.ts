import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

// join_public_crew against this draft's own database, as real signed-in members.
const base = 'http://127.0.0.1:8001';
const users: string[] = [];
const groups: string[] = [];
const key = () => process.env['SUPABASE_SERVICE_ROLE_KEY'] ?? '';
async function call(path: string, token: string, method = 'GET', body?: unknown) {
  const res = await fetch(`${base}${path}`, { method, headers: { apikey: key(), Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const text = await res.text();
  return { ok: res.ok, data: text ? JSON.parse(text) : null };
}
const admin = (path: string, method = 'GET', body?: unknown) => call(path, key(), method, body);
async function account() {
  const email = `${randomUUID()}@example.com`, password = randomUUID();
  const user = await admin('/auth/v1/admin/users', 'POST', { email, password, email_confirm: true });
  users.push(user.data.id);
  const session = await call('/auth/v1/token?grant_type=password', key(), 'POST', { email, password });
  return { id: user.data.id as string, token: session.data.access_token as string };
}
async function crew(ownerId: string, isPublic: boolean) {
  const g = await admin('/rest/v1/groups', 'POST', { name: `Test ${randomUUID().slice(0, 6)}`, owner_id: ownerId, kind: 'group', is_public: isPublic });
  const id = g.data[0].id as string;
  groups.push(id);
  return id;
}
const join = (token: string, groupId: string) => call('/rest/v1/rpc/join_public_crew', token, 'POST', { _group_id: groupId });

describe.skipIf(!process.env['SUPABASE_SERVICE_ROLE_KEY'])('join_public_crew', () => {
  afterAll(async () => {
    for (const id of groups) {
      await admin(`/rest/v1/crew_join_requests?group_id=eq.${id}`, 'DELETE');
      await admin(`/rest/v1/group_members?group_id=eq.${id}`, 'DELETE');
      await admin(`/rest/v1/groups?id=eq.${id}`, 'DELETE');
    }
    for (const id of users) {
      await admin(`/rest/v1/user_blocks?or=(blocker_id.eq.${id},blocked_id.eq.${id})`, 'DELETE');
      await admin(`/auth/v1/admin/users/${id}`, 'DELETE');
    }
  });

  it('joins a public crew once without a pact or goal gate, and refuses private crews and blocked members', async () => {
    const owner = await account(), joiner = await account(), blocked = await account();
    const pub = await crew(owner.id, true), priv = await crew(owner.id, false);

    const first = await join(joiner.token, pub);
    expect(first.ok).toBe(true);
    expect(first.data.changed).toBe(true);
    const again = await join(joiner.token, pub);
    expect(again.ok).toBe(true);
    expect(again.data.changed).toBe(false);
    const rows = await admin(`/rest/v1/group_members?group_id=eq.${pub}&user_id=eq.${joiner.id}&select=pact_signed_at,personal_goal`);
    expect(rows.data).toHaveLength(1);
    expect(rows.data[0].pact_signed_at).not.toBeNull();
    expect(rows.data[0].personal_goal).toBe('');
    const requests = await admin(`/rest/v1/crew_join_requests?group_id=eq.${pub}&requester_id=eq.${joiner.id}&select=id`);
    expect(requests.data).toEqual([]);
    const pendingGoals = await call(`/rest/v1/group_members?user_id=eq.${joiner.id}&personal_goal=is.null&groups.is_public=eq.false&groups.ended_at=is.null&select=group_id,groups!inner(ended_at,is_public)`, joiner.token);
    expect(pendingGoals.data).toEqual([]);

    expect((await join(joiner.token, priv)).ok).toBe(false);

    await admin('/rest/v1/user_blocks', 'POST', { blocker_id: owner.id, blocked_id: blocked.id });
    expect((await join(blocked.token, pub)).ok).toBe(false);
  });

  it('owners cannot make their own crew public', async () => {
    const owner = await account();
    const priv = await crew(owner.id, false);
    await call(`/rest/v1/groups?id=eq.${priv}`, owner.token, 'PATCH', { is_public: true });
    const row = await admin(`/rest/v1/groups?id=eq.${priv}&select=is_public`);
    expect(row.data[0].is_public).toBe(false);
  });
});
