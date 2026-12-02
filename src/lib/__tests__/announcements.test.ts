import { describe, expect, it, vi } from 'vitest';
import {
  announcementActive, announcementDeliveryAllowed, announcementEligible,
  announcementLocalWindow, runAnnouncement, WORKOUT_MATCH_ANNOUNCEMENT,
  type AnnouncementMember, type AnnouncementDeps,
} from '../announcements';

const now = new Date('2026-12-02T13:04:00Z');
const member: AnnouncementMember = {
  newVersionEnabled: true, appVersion: 'new', pushEnabled: true, hasDevice: true,
  usedMatch: false, alreadyClaimed: false, accountUnavailable: false, timezone: 'UTC',
};
describe('Workout Match announcement', () => {
  it('allows a new-version opted-in member with a device', () => expect(announcementEligible(member, now)).toBe(true));
  it.each([
    { appVersion: 'classic' }, { newVersionEnabled: false }, { pushEnabled: false },
    { hasDevice: false }, { usedMatch: true }, { alreadyClaimed: true }, { accountUnavailable: true },
  ])('excludes ineligible members: %j', change => expect(announcementEligible({ ...member, ...change }, now)).toBe(false));
  it.each([
    ['07:59:59', false], ['08:00:00', true], ['20:59:59', true], ['21:00:00', false],
  ])('UTC window at %s is %s', (time, expected) => expect(announcementLocalWindow('UTC', new Date(`2026-12-02T${time}Z`))).toBe(expected));
  it('uses member timezones, including fractional offsets and default UTC', () => {
    expect(announcementLocalWindow('America/Los_Angeles', now)).toBe(false);
    expect(announcementLocalWindow('Asia/Kolkata', now)).toBe(true);
    expect(announcementLocalWindow(null, now)).toBe(true);
    expect(announcementLocalWindow('invalid', now)).toBe(true);
  });
  it('ends exactly seven days later and never sends before launch', () => {
    expect(Date.parse(WORKOUT_MATCH_ANNOUNCEMENT.endsAt) - Date.parse(WORKOUT_MATCH_ANNOUNCEMENT.startsAt)).toBe(7 * 86400000);
    expect(announcementActive(new Date('2026-12-02T13:03:59Z'))).toBe(false);
    expect(announcementActive(now)).toBe(true);
    expect(announcementActive(new Date('2026-12-09T13:03:59Z'))).toBe(true);
    expect(announcementActive(new Date('2026-12-09T13:04:00Z'))).toBe(false);
    expect(announcementActive(new Date('2027-01-01'))).toBe(false);
  });
  it('fails closed outside production and inside drafts', () => {
    const prod = 'https://pactara.lovable.app/api/public/hooks/workout-match-announcement';
    const db = 'https://example.supabase.co';
    expect(announcementDeliveryAllowed(prod, false, undefined, db)).toBe(true);
    expect(announcementDeliveryAllowed(prod, true, undefined, db)).toBe(false);
    expect(announcementDeliveryAllowed(prod, false, 'draft', db)).toBe(false);
    expect(announcementDeliveryAllowed('https://id-preview--example.lovable.app', false, undefined, db)).toBe(false);
    expect(announcementDeliveryAllowed(prod, false, undefined, 'http://127.0.0.1:8001')).toBe(false);
    expect(announcementDeliveryAllowed(prod, false, undefined, undefined)).toBe(false);
  });
  function deps(push = vi.fn(async () => 1)) {
    const claims = new Set<string>();
    const d: AnnouncementDeps = {
      candidates: async () => [{ user_id: 'new', timezone: 'UTC' }],
      claim: async id => { if (claims.has(id)) return false; claims.add(id); return true; },
      finish: vi.fn(async () => {}), push,
    };
    return d;
  }
  it('claims once even with overlapping runs', async () => {
    const d = deps();
    const results = await Promise.all([runAnnouncement(d, now), runAnnouncement(d, now)]);
    expect(results.reduce((n, r) => n + r.claimed, 0)).toBe(1);
    expect(d.push).toHaveBeenCalledTimes(1);
    expect(await runAnnouncement(d, now)).toEqual({ eligible: 1, claimed: 0, delivered: 0, failed: 0 });
  });
  it('keeps a failed claim forever rather than risking duplicate delivery', async () => {
    const d = deps(vi.fn(async () => { throw new Error('provider failure'); }));
    expect(await runAnnouncement(d, now)).toEqual({ eligible: 1, claimed: 1, delivered: 0, failed: 1 });
    await runAnnouncement(d, now);
    expect(d.push).toHaveBeenCalledTimes(1);
    expect(d.finish).toHaveBeenCalledWith('new', 'workout-match-2026-12', 'failed');
  });
  it('does not read candidates after expiry', async () => {
    const d = deps(); d.candidates = vi.fn(d.candidates);
    await runAnnouncement(d, new Date('2026-12-09T13:04:00Z'));
    expect(d.candidates).not.toHaveBeenCalled(); expect(d.push).not.toHaveBeenCalled();
  });
  it('checks the real clock again before delivery when a run crosses the cutoff', async () => {
    const d = deps();
    await runAnnouncement(d, now, () => new Date('2026-12-09T13:04:00Z'));
    expect(d.push).not.toHaveBeenCalled(); expect(d.finish).not.toHaveBeenCalled();
  });
  it('caps recipients at 500 and counts delivered members, not devices', async () => {
    const d = deps(vi.fn(async () => 3));
    d.candidates = async () => Array.from({ length: 510 }, (_, i) => ({ user_id: String(i), timezone: 'UTC' }));
    expect(await runAnnouncement(d, now)).toEqual({ eligible: 500, claimed: 500, delivered: 500, failed: 0 });
  });
});