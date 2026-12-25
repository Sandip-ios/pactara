import { describe, expect, it } from 'vitest';
import { recentCrewCheckIns, shouldPromptCrewDiscovery, signupCrews, type SignupCrew } from '../signup-crews';
import { signupProgress, signupSteps } from '../new-signup';

const crew = (id: string, changes: Partial<SignupCrew> = {}): SignupCrew => ({
  id, name: id, about: null, memberCount: 3, limit: 8, isPublic: false, daysPerWeek: 5, crewStreak: 0,
  ownerFirstName: 'Maya', members: [], requestId: null, requested: false, isMember: false,
  emoji: '🔥', createdAt: '2026-12-01T00:00:00Z', recentCheckIns: 0, ...changes,
});

describe('crew signup selection', () => {
  it('shows at most 3 crews, ranked by seven-day check-ins', () => {
    expect(signupCrews([crew('a', { recentCheckIns: 2 }), crew('b', { recentCheckIns: 12 }), crew('c', { recentCheckIns: 9 }), crew('d', { recentCheckIns: 6 })]).map(c => c.id)).toEqual(['b', 'c', 'd']);
  });
  it('breaks equal-count ties by newest crew', () => {
    expect(signupCrews([crew('old'), crew('new', { createdAt: '2026-12-08T00:00:00Z' })]).map(c => c.id)).toEqual(['new', 'old']);
  });
  it('never shows solo crews', () => {
    expect(signupCrews([crew('solo', { memberCount: 1, recentCheckIns: 100 }), crew('open')]).map(c => c.id)).toEqual(['open']);
  });
  it('never shows full crews', () => {
    expect(signupCrews([crew('full', { memberCount: 8 }), crew('open', { memberCount: 7 })]).map(c => c.id)).toEqual(['open']);
  });
  it('omits crews the person already belongs to', () => {
    expect(signupCrews([crew('mine', { isMember: true }), crew('open')]).map(c => c.id)).toEqual(['open']);
  });
  it('retains pending request state on reload', () => {
    expect(signupCrews([crew('pending', { requested: true })])[0]?.requested).toBe(true);
  });
  it('counts only this crew in the rolling last 7 days, including the boundary', () => {
    const now = Date.parse('2026-12-08T18:26:00Z');
    const rows = [
      { group_id: 'a', created_at: '2026-12-01T18:26:00Z' },
      { group_id: 'a', created_at: '2026-12-01T18:25:59Z' },
      { group_id: 'a', created_at: '2026-12-08T18:26:00Z' },
      { group_id: 'b', created_at: '2026-12-08T18:26:00Z' },
      { group_id: null, created_at: '2026-12-08T18:26:00Z' },
      { group_id: 'a', created_at: '2026-12-08T18:26:01Z' },
    ];
    expect(recentCrewCheckIns(rows, 'a', now)).toBe(2);
  });
  it('keeps the signup step position and progress', () => {
    expect(signupProgress('method', 'adult', 'crew')).toEqual({ index: 8, total: 13 });
  });
  it('invite signup still skips the crew step', () => {
    expect(signupSteps('adult', 'invited')).toEqual(['name', 'username', 'birthday', 'privacy', 'account', 'photo', 'plan']);
    expect(signupSteps('adult', 'invited')).not.toContain('method');
  });
});

describe('one-time owner findability prompt', () => {
  const owner = { new_version_enabled: true, app_version: 'new' };
  const eligible = { ownerId: 'owner', discoverable: false, endedAt: null, kind: 'group', memberCount: 3, seenAt: null };
  it('prompts the new-version owner of an eligible private crew', () => {
    expect(shouldPromptCrewDiscovery(eligible, 'owner', owner)).toBe(true);
  });
  it('does not prompt a different member', () => {
    expect(shouldPromptCrewDiscovery(eligible, 'member', owner)).toBe(false);
  });
  it('does not prompt an owner on classic', () => {
    expect(shouldPromptCrewDiscovery(eligible, 'owner', { ...owner, app_version: 'classic' })).toBe(false);
  });
  it('does not prompt already-findable crews', () => {
    expect(shouldPromptCrewDiscovery({ ...eligible, discoverable: true }, 'owner', owner)).toBe(false);
  });
  it('does not prompt ended crews', () => {
    expect(shouldPromptCrewDiscovery({ ...eligible, endedAt: '2026-12-07T00:00:00Z' }, 'owner', owner)).toBe(false);
  });
  it('does not prompt solo crews or one-member groups', () => {
    expect(shouldPromptCrewDiscovery({ ...eligible, kind: 'solo' }, 'owner', owner)).toBe(false);
    expect(shouldPromptCrewDiscovery({ ...eligible, memberCount: 1 }, 'owner', owner)).toBe(false);
  });
  it('never prompts a seen crew again, including private choice or swipe dismissal', () => {
    expect(shouldPromptCrewDiscovery({ ...eligible, seenAt: '2026-12-08T18:26:00Z' }, 'owner', owner)).toBe(false);
  });
});