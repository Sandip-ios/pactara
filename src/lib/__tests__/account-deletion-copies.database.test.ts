import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';

const base = 'http://127.0.0.1:8001';
const created: string[] = [];
const key = () => { const k = process.env['SUPABASE_SERVICE_ROLE_KEY']; if (!k) throw new Error('Draft auth credentials unavailable'); return k; };
async function admin<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const r = await fetch(`${base}${path}`, { method, headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', Prefer: 'return=representation' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  if (!r.ok) throw new Error(`Draft request failed: ${r.status} ${await r.text()}`);
  const t = await r.text(); return (t ? JSON.parse(t) : null) as T;
}
const rows = (table: string, filter: string) => admin<Record<string, unknown>[]>(`/rest/v1/${table}?${filter}`);
async function account(name: string) {
  const u = await admin<{ id: string }>('/auth/v1/admin/users', 'POST', { email: `${randomUUID()}@example.com`, password: randomUUID(), email_confirm: true });
  created.push(u.id);
  await admin(`/rest/v1/profiles?id=eq.${u.id}`, 'PATCH', { name });
  return u.id;
}

// Draft-local only: real auth deletion runs the same cascade deleteMyAccount triggers.
describe.skipIf(!process.env['PGHOST'] || !process.env['SUPABASE_SERVICE_ROLE_KEY'])('Account deletion and saved copies', () => {
  afterAll(async () => { for (const id of created) if ((await rows('profiles', `id=eq.${id}`)).length) await admin(`/auth/v1/admin/users/${id}`, 'DELETE'); });

  it('deletes the author workouts and share links, keeps others copies without the author link or name', async () => {
    const authorName = `Author ${randomUUID().slice(0, 8)}`;
    const author = await account(authorName);
    const saver = await account('Saver');
    const [own] = await admin<{ id: string }[]>('/rest/v1/workouts', 'POST', { user_id: author, name: 'Leg day' });
    const code = randomUUID().replace(/-/g, '').slice(0, 8);
    await admin('/rest/v1/shared_workouts', 'POST', { code, owner_id: author, workout_id: own!.id, name: 'Leg day' });
    const [wCopy] = await admin<{ id: string }[]>('/rest/v1/workouts', 'POST', { user_id: saver, name: 'Leg day', source_user_id: author, source_share_code: code });
    const [meal] = await admin<{ id: string }[]>('/rest/v1/meals', 'POST', { user_id: author, name: 'Oats', snapshot: { title: 'Oats', type: null, foods: [], items: [] } });
    const [mCopy] = await admin<{ id: string }[]>('/rest/v1/meals', 'POST', { user_id: saver, name: 'Oats', snapshot: { title: 'Oats', type: null, foods: [], items: [], fromName: authorName }, source_user_id: author, source_name: authorName, source_meal_id: meal!.id });
    const attId = randomUUID(); await admin('/rest/v1/meal_attachments', 'POST', { kind: 'post', content_id: attId, owner_id: saver, snapshot: { title: 'Oats', fromName: authorName, fromUserId: author, mealId: mCopy!.id } });
    // Same name, no id link (or a different person's id): must survive.
    const twin = await account(authorName);
    const [twinCopy] = await admin<{ id: string }[]>('/rest/v1/meals', 'POST', { user_id: saver, name: 'Rice', snapshot: { title: 'Rice', type: null, foods: [], items: [] }, source_user_id: twin, source_name: authorName });
    const nameOnlyId = randomUUID(); await admin('/rest/v1/meal_attachments', 'POST', { kind: 'post', content_id: nameOnlyId, owner_id: saver, snapshot: { title: 'Toast', fromName: authorName } });

    await admin(`/auth/v1/admin/users/${author}`, 'DELETE');

    expect(await rows('workouts', `user_id=eq.${author}`)).toEqual([]);
    expect(await rows('shared_workouts', `code=eq.${code}`)).toEqual([]);
    const [w] = await rows('workouts', `id=eq.${wCopy!.id}`);
    expect(w?.['source_user_id']).toBeNull();
    const [m] = await rows('meals', `id=eq.${mCopy!.id}`);
    expect(m?.['source_user_id']).toBeNull();
    expect(m?.['source_name']).toBeNull();
    expect(m?.['source_meal_id']).toBeNull();
    const [a] = await rows('meal_attachments', `content_id=eq.${attId}`);
    expect((a?.['snapshot'] as Record<string, unknown>)['fromName']).toBeUndefined();
    expect((a?.['snapshot'] as Record<string, unknown>)['fromUserId']).toBeUndefined();
    const [t] = await rows('meals', `id=eq.${twinCopy!.id}`);
    expect(t?.['source_name']).toBe(authorName);
    expect(t?.['source_user_id']).toBe(twin);
    const [n] = await rows('meal_attachments', `content_id=eq.${nameOnlyId}`);
    expect((n?.['snapshot'] as Record<string, unknown>)['fromName']).toBe(authorName);
    await admin(`/rest/v1/meal_attachments?content_id=in.(${attId},${nameOnlyId})`, 'DELETE');
  });
});
