import { describe, expect, it } from 'vitest';
import { crewHasRoom, crewMemberLimit, decideInviteResolution, MAX_GROUP_MEMBERS } from '../invite-resolver';
import { filterDiscovery, listedInDiscovery, publicFirst, requestCanApprove, type DiscoveryCrew } from '../crew-join';
import { shownInFindACrew } from '../crew-discovery-rules';
import { crewAccessLabel } from '../crew-cover';
import { crewCheckInCountLabel, crewFeedEntryAllowed, crewParticipant, crewMenuRules, crewPushAllowed, dayInLabel, publicTodayLine, recentCheckIns } from '../public-crew';
import { pendingGoalGroup } from '../member-goal.functions';
import { signupCrews, type SignupCrew } from '../signup-crews';

const crew = (id: string, over: Partial<DiscoveryCrew> = {}): DiscoveryCrew => ({ id, name: id, about: null, memberCount: 3, limit: 8, isPublic: false, daysPerWeek: 5, crewStreak: 0, ownerFirstName: 'A', members: [], requestId: null, requested: false, isMember: false, ...over });

describe('public crew participants and Posts', () => {
  it('excludes only the public owner, leaving private owners and participants unchanged', () => {
    const roster = ['pactara', 'celeste'];
    expect(roster.filter(id => crewParticipant(true, 'pactara', id))).toEqual(['celeste']);
    expect(roster.filter(id => crewParticipant(false, 'pactara', id))).toEqual(roster);
    expect(crewParticipant(true, 'pactara', 'pactara')).toBe(false);
  });
  it('never allows a pending or nudge entry in public Posts', () => {
    expect(crewFeedEntryAllowed(true, 'not_yet')).toBe(false);
    expect(crewFeedEntryAllowed(false, 'not_yet')).toBe(true);
  });
  it('public Today shows attendance, not a due or pending participant count', () => {
    expect(crewCheckInCountLabel(true, 1, 2)).toBe('1 checked in today');
    expect(crewCheckInCountLabel(false, 1, 2)).toBe('1 of 2 checked in');
  });
  it('public Posts only allows check-ins and posts, preserving private status entries', () => {
    const kinds = ['checkins', 'update', 'missed', 'rested', 'quiet', 'milestone'];
    expect(kinds.filter(k => crewFeedEntryAllowed(true, k))).toEqual(['checkins', 'update']);
    expect(kinds.filter(k => crewFeedEntryAllowed(false, k))).toEqual(kinds);
  });
});

describe('member cap only applies to private crews', () => {
  it('private crews stop at the cap, public crews never do', () => {
    expect(crewMemberLimit(false)).toBe(MAX_GROUP_MEMBERS);
    expect(crewMemberLimit(true)).toBeNull();
    expect(crewHasRoom(MAX_GROUP_MEMBERS, false)).toBe(false);
    expect(crewHasRoom(500, true)).toBe(true);
  });
  it('approving into a full private crew is refused; a public crew is fine', () => {
    expect(requestCanApprove(8, false, false, 'pending')).toBe(false);
    expect(requestCanApprove(8, false, false, 'pending', true)).toBe(true);
  });
  it('invite links to a full public crew still join', () => {
    const base = { groupId: '00000000-0000-0000-0000-000000000001', isAuthenticated: true, isMember: false, profileComplete: true };
    expect(decideInviteResolution({ ...base, group: { id: 'g', name: 'G', emoji: '', memberCount: 8, active: true } })).toBe('GROUP_FULL');
    expect(decideInviteResolution({ ...base, group: { id: 'g', name: 'G', emoji: '', memberCount: 140, active: true, isPublic: true } })).toBe('JOIN_REQUIRED');
  });
  it('"Spots open" keeps public crews', () => {
    expect(filterDiscovery([crew('full', { memberCount: 8 }), crew('pub', { isPublic: true, limit: null, memberCount: 140 })], 'any', true).map(c => c.id)).toEqual(['pub']);
  });
});

describe('public crews in discovery', () => {
  const classicOwner = { new_version_enabled: false, app_version: 'classic' };
  it('are listed even when not discoverable and run by a classic owner', () => {
    expect(listedInDiscovery({ isPublic: true, discoverable: false }, classicOwner, shownInFindACrew)).toBe(true);
    expect(listedInDiscovery({ isPublic: false, discoverable: false }, classicOwner, shownInFindACrew)).toBe(false);
  });
  it('come first', () => {
    expect(publicFirst([crew('a'), crew('p', { isPublic: true }), crew('b')]).map(c => c.id)).toEqual(['p', 'a', 'b']);
  });
  it('lead the signup list without counting toward the private top 3', () => {
    const s = (id: string, over: Partial<SignupCrew> = {}): SignupCrew => ({ ...crew(id), emoji: '', createdAt: '2026-12-01T00:00:00Z', recentCheckIns: 1, ...over });
    const list = signupCrews([s('a'), s('b'), s('c'), s('d'), s('p', { isPublic: true, limit: null, memberCount: 1 })]);
    expect(list.map(c => c.id)[0]).toBe('p');
    expect(list.filter(c => !c.isPublic)).toHaveLength(3);
  });
});

describe('crewAccessLabel public case', () => {
  const owner = { new_version_enabled: true, app_version: 'new' };
  it('Public wins over discoverable', () => {
    expect(crewAccessLabel({ kind: 'group', ended_at: null, discoverable: true, is_public: true }, owner)).toEqual({ label: 'Public', icon: 'globe' });
    expect(crewAccessLabel({ kind: 'group', ended_at: null, discoverable: false, is_public: true }, null)).toEqual({ label: 'Public', icon: 'globe' });
  });
});

describe('public crew notifications', () => {
  it('mute check-ins, crew progress, nudges and crew streak', () => {
    for (const kind of ['check_in', 'crew_progress', 'nudge', 'crew_streak'] as const) {
      expect(crewPushAllowed(kind, true)).toBe(false);
      expect(crewPushAllowed(kind, false)).toBe(true);
    }
  });
  it('mute workout started/finished, thoughts and chat messages', () => {
    for (const kind of ['workout', 'thought', 'chat'] as const) {
      expect(crewPushAllowed(kind, true)).toBe(false);
      expect(crewPushAllowed(kind, false)).toBe(true);
    }
  });
  it('keep direct interactions', () => {
    for (const kind of ['cheer', 'comment', 'reply', 'mention'] as const) expect(crewPushAllowed(kind, true)).toBe(true);
  });
});

describe('public crew Today wording', () => {
  it('day header and viewer line', () => {
    expect(dayInLabel(true, 48, 142)).toBe('48 in today');
    expect(dayInLabel(false, 2, 4)).toBe('2 of 4 in');
    expect(publicTodayLine(false, 4)).toBe("You're not in yet today. Check in to keep your 4-day streak going.");
  });
  it('recent list is newest first and capped', () => {
    const rows = ['07:15', '07:42', '06:00', '08:00', '05:00', '09:00'].map(t => ({ createdAt: `2026-12-08T${t}:00Z`, t }));
    expect(recentCheckIns(rows).map(r => r.t)).toEqual(['09:00', '08:00', '07:42', '07:15', '06:00']);
  });
});

describe('public crew goals and menu', () => {
  it('hides goal and pact rows and uses public wording', () => {
    expect(crewMenuRules(true)).toEqual({ subtitle: 'Public. Anyone can join.', showGoal: false, showPact: false });
  });
  it('keeps both rows and private wording for private crews', () => {
    expect(crewMenuRules(false)).toEqual({ subtitle: 'Private. Only members see inside.', showGoal: true, showPact: true });
  });
  it('never returns a public crew from the pending-goal selection', () => {
    expect(pendingGoalGroup([{ group_id: 'public', groups: { is_public: true } }])).toBeNull();
    expect(pendingGoalGroup([
      { group_id: 'public', groups: { is_public: true } },
      { group_id: 'private', groups: { is_public: false } },
    ])).toBe('private');
  });
});
