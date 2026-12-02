import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { announcementDeps } from '../announcements.server';
import { runAnnouncement } from '../announcements';

// Disposable QA accounts in this draft only. No real FCM, web push, seed or migration data.
describe.skipIf(!process.env['SUPABASE_SERVICE_ROLE_KEY'] || !process.env['LOVABLE_DRAFT_ID'])('draft announcement captured delivery', () => {
  it('sends only to a new opted-in non-Match member, once, then removes all QA data', async () => {
    const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
    if (!key) throw new Error('No local credential');
    const db = createClient('http://127.0.0.1:8001', key, { auth: { persistSession: false, autoRefreshToken: false } });
    const ids: string[] = [];
    const labels = ['new with push', 'classic', 'push off', 'used Match'] as const;
    const captured: string[] = [];
    const now = new Date('2026-12-02T13:04:00Z');
    try {
      for (const label of labels) {
        const user = await db.auth.admin.createUser({ email: `${randomUUID()}@example.com`, email_confirm: true });
        if (user.error || !user.data.user) throw new Error(user.error?.message || 'No QA user');
        const id = user.data.user.id; ids.push(id);
        const changes = await db.from('profiles').update({ app_version: label === 'classic' ? 'classic' : 'new', new_version_enabled: true, timezone: 'UTC' }).eq('id', id);
        if (changes.error) throw changes.error;
        const prefs = await db.from('notification_preferences').upsert({ user_id: id, push_enabled: label !== 'push off' });
        if (prefs.error) throw prefs.error;
        const device = await db.from('fcm_tokens').insert({ user_id: id, token: `captured-only-${randomUUID()}`, platform: 'ios' });
        if (device.error) throw device.error;
        if (label === 'used Match') {
          const setup = await db.from('match_setups').insert({ user_id: id });
          if (setup.error) throw setup.error;
        }
      }
      const d = announcementDeps(db, async id => { captured.push(id); return 1; });
      // Restrict capture to the four temporary accounts, never another draft member.
      const candidates = d.candidates;
      d.candidates = async date => (await candidates(date)).filter(m => ids.includes(m.user_id));
      const first = await runAnnouncement(d, now);
      expect(first).toEqual({ eligible: 1, claimed: 1, delivered: 1, failed: 0 });
      expect(captured).toEqual([ids[0]]);
      const second = await runAnnouncement(d, now);
      expect(second).toEqual({ eligible: 0, claimed: 0, delivered: 0, failed: 0 });
      expect(captured).toHaveLength(1);
      console.info('Captured QA: new with push received; classic, push off, used Match skipped. Second run: no recipients.');
      const rejected = await createClient('http://127.0.0.1:8001', process.env['SUPABASE_PUBLISHABLE_KEY'] || '').rpc('claim_announcement', { _user_id: ids[0], _announcement: 'workout-match-2026-12' });
      expect(rejected.error).not.toBeNull();
      const ticket = await db.from('announcement_hook_tickets').insert({}).select('token').single();
      if (ticket.error) throw ticket.error;
      try {
        expect((await db.rpc('consume_announcement_ticket', { _token: ticket.data.token })).data).toBe(true);
        expect((await db.rpc('consume_announcement_ticket', { _token: ticket.data.token })).data).toBe(false);
      } finally { await db.from('announcement_hook_tickets').delete().eq('token', ticket.data.token); }
    } finally {
      for (const id of ids) {
        // Remove device/preference rows explicitly as older tables may not cascade.
        for (const table of ['announcement_sends', 'match_history', 'match_setups', 'fcm_tokens', 'notification_preferences']) {
          const removed = await db.from(table).delete().eq('user_id', id);
          if (removed.error) throw removed.error;
        }
        const removed = await db.auth.admin.deleteUser(id);
        if (removed.error) throw removed.error;
      }
      if (ids.length) {
        const remaining = await db.from('profiles').select('id').in('id', ids);
        expect(remaining.data).toEqual([]);
        const claims = await db.from('announcement_sends').select('user_id').in('user_id', ids);
        expect(claims.data).toEqual([]);
      }
      console.info('All four temporary members, devices, preferences, Match rows, claims and tickets removed.');
    }
  });
});