import { describe, expect, it } from 'vitest';
import { crewsTab, crewIsFull, crewIsSolo, crewMemberLabel, crewRowSubtitle, crewSearchCountLabel, discoverySections, PUBLIC_STACK_LIMIT, searchDiscovery, splitCrewName } from '../crews-page';
import type { CrewSearchCrew } from '../crews-page';
type CrewRowInput = Parameters<typeof crewRowSubtitle>[0];
const row = (overrides: Partial<CrewRowInput> = {}) => crewRowSubtitle({ kind: 'group', accessLabel: 'Invite only', isPublic: false, memberCount: 3, doneCount: 1, ...overrides });
const crew = (id: string, overrides: Partial<CrewSearchCrew> = {}): CrewSearchCrew => ({ id, name: id, about: null, memberCount: 3, limit: 8, isPublic: false, daysPerWeek: 3, crewStreak: 0, ownerFirstName: 'Maya', members: [], requestId: null, requested: false, isMember: false, ...overrides });
describe('new Crews tabs and sections', () => {
  it('shows all 18 public crews without See all, in their current order', () => {
    const crews = Array.from({ length: 18 }, (_, i) => crew(`public-${i}`, { isPublic: true }));
    const result = discoverySections(crews);
    expect(PUBLIC_STACK_LIMIT).toBe(30);
    expect(result.publicStack).toEqual(crews);
    expect(result.showAllPublic).toBe(false);
  });
  it('shows all 30 public crews without See all at the limit', () => {
    const result = discoverySections(Array.from({ length: 30 }, (_, i) => crew(`${i}`, { isPublic: true })));
    expect(result.publicStack).toHaveLength(30);
    expect(result.showAllPublic).toBe(false);
  });
  it('shows the first 30 of 31 public crews with See all, keeping the full route list', () => {
    const crews = Array.from({ length: 31 }, (_, i) => crew(`public-${i}`, { isPublic: true }));
    const result = discoverySections(crews);
    expect(result.publicStack).toEqual(crews.slice(0, 30));
    expect(result.showAllPublic).toBe(true);
    expect(result.publicCrews).toEqual(crews);
  });
  it('defaults to Your crews with at least one membership', () => { expect(crewsTab(null, 1)).toBe('yours'); });
  it('defaults to Find a crew without membership', () => { expect(crewsTab(null, 0)).toBe('find'); });
  it('preserves either explicit session choice regardless of membership', () => { expect(crewsTab('find', 2)).toBe('find'); expect(crewsTab('yours', 0)).toBe('yours'); });
  it('never lists crews the viewer already belongs to', () => { const result = discoverySections([crew('mine', { isMember: true }), crew('public-mine', { isMember: true, isPublic: true }), crew('other')]); expect(result.publicCrews).toEqual([]); expect(result.privateCrews.map(c => c.id)).toEqual(['other']); });
  it('puts full private crews last while keeping each group in its original order', () => { const result = discoverySections([crew('full', { memberCount: 8 }), crew('open1'), crew('public', { isPublic: true, limit: null }), crew('open2'), crew('full2', { memberCount: 9 })]); expect(result.privateCrews.map(c => c.id)).toEqual(['open1', 'open2', 'full', 'full2']); expect(result.publicCrews.map(c => c.id)).toEqual(['public']); });
  it('uses the existing cap, with no cap for public crews', () => { expect(crewIsFull(crew('at-cap', { limit: 8, memberCount: 8 }))).toBe(true); expect(crewIsFull(crew('below', { limit: 8, memberCount: 7 }))).toBe(false); expect(crewIsFull(crew('public', { limit: null, memberCount: 142 }))).toBe(false); });
});
describe('Find a crew keyword search', () => {
  it('matches names case-insensitively and accent-insensitively', () => {
    const result = searchDiscovery([crew('curacao', { name: 'Curaçao runners', isPublic: true })], 'curacao');
    expect(result?.publicCrews.map(c => c.id)).toEqual(['curacao']);
    expect(splitCrewName('Curaçao runners', 'CURACAO')).toEqual([
      { text: 'Curaçao', matched: true },
      { text: ' runners', matched: false },
    ]);
  });
  it('matches the about text without highlighting an unmatched name', () => {
    const result = searchDiscovery([crew('about', { name: 'Sunday crew', about: 'Curaçao training together', isPublic: true })], 'curacao');
    expect(result?.count).toBe(1);
    expect(splitCrewName('Sunday crew', 'curacao')).toEqual([{ text: 'Sunday crew', matched: false }]);
  });
  it('excludes joined and hidden private crews', () => {
    const result = searchDiscovery([
      crew('mine', { name: 'Running mine', isMember: true }),
      crew('hidden', { name: 'Running hidden', discoverable: false }),
      crew('shown', { name: 'Running shown', discoverable: true }),
    ], 'running');
    expect(result?.privateCrews.map(c => c.id)).toEqual(['shown']);
  });
  it('keeps public crews first and full private crews last without the normal card cap', () => {
    const publicCrews = Array.from({ length: 31 }, (_, i) => crew(`public-${i}`, { name: `Run ${i}`, isPublic: true }));
    const result = searchDiscovery([
      crew('full-private', { name: 'Run full', memberCount: 8 }),
      ...publicCrews,
      crew('open-private', { name: 'Run open' }),
    ], 'run');
    expect(result?.publicCrews).toHaveLength(31);
    expect(result?.privateCrews.map(c => c.id)).toEqual(['open-private', 'full-private']);
  });
  it('uses singular and plural count labels', () => {
    expect(crewSearchCountLabel(1)).toBe('1 CREW');
    expect(crewSearchCountLabel(2)).toBe('2 CREWS');
    expect(searchDiscovery([crew('one', { name: 'Runner', isPublic: true })], 'runner')?.countLabel).toBe('1 CREW');
  });
  it('returns to normal sections for an empty or whitespace query', () => {
    expect(searchDiscovery([crew('one')], '')).toBeNull();
    expect(searchDiscovery([crew('one')], '   ')).toBeNull();
  });
});
describe('discovery member counts shared by public cards and private rows', () => {
  it('uses singular for one member', () => { expect(crewMemberLabel(1)).toBe('1 member'); });
  it('uses plural for two members', () => { expect(crewMemberLabel(2)).toBe('2 members'); });
  it('uses plural for zero members', () => { expect(crewMemberLabel(0)).toBe('0 members'); });
});
describe('new Crews row line', () => {
  it('says "Just you" only for solo crews', () => {
    expect(row({ kind: 'solo', accessLabel: null, memberCount: 1, doneCount: 0 })).toEqual({ solo: true, access: null, count: '' });
  });
  it('shows a one-member public crew its access label and today count', () => {
    expect(row({ kind: 'group', accessLabel: 'Public', isPublic: true, memberCount: 1, doneCount: 0 })).toEqual({ solo: false, access: 'Public', count: '0 in today' });
  });
  it('shows a one-member private crew its access label and today count', () => {
    expect(row({ kind: 'group', accessLabel: 'Invite only', memberCount: 1, doneCount: 0 })).toEqual({ solo: false, access: 'Invite only', count: '0 of 1 in today' });
  });
  it('leaves the access label off the line until the crew access is known', () => {
    expect(row({ kind: 'group', accessLabel: null, memberCount: 1, doneCount: 0 })).toEqual({ solo: false, access: null, count: '0 of 1 in today' });
  });
  it('counts public crews without a cap and private crews against their members', () => {
    expect(row({ kind: 'group', accessLabel: 'Public', isPublic: true, memberCount: 142, doneCount: 4 }).count).toBe('4 in today');
    expect(row({ kind: 'group', memberCount: 5, doneCount: 3 }).count).toBe('3 of 5 in today');
  });
});
describe('the one solo rule', () => {
  it('gives the solo view only to crews whose kind is solo', () => {
    expect(crewIsSolo({ kind: 'solo' })).toBe(true);
  });
  it('treats a one-member group crew as a crew, public or private', () => {
    expect(crewIsSolo({ kind: 'group' })).toBe(false);
    expect(crewIsSolo({ kind: 'partner' })).toBe(false);
  });
  it('treats a crew whose kind is not known yet as a crew', () => {
    expect(crewIsSolo({ kind: null })).toBe(false);
    expect(crewIsSolo({ kind: undefined })).toBe(false);
  });
  it('keeps memberCount out of the decision on every surface that asks it', () => {
    // Home's Today card, Home's feed and the crew page's Activity tab all ask
    // this helper, so a one-member group crew cannot get the solo view there.
    const oneMemberGroupCrew = { kind: 'group', memberCount: 1, inCount: 0, dueCount: 1 };
    expect(crewIsSolo(oneMemberGroupCrew)).toBe(false);
    expect(crewIsSolo({ ...oneMemberGroupCrew, kind: 'solo' })).toBe(true);
  });
  it('is the same rule the crews-list row line uses', () => {
    for (const kind of ['solo', 'group', 'partner', null, undefined] as const) {
      const crew = { kind, accessLabel: 'Invite only', isPublic: false, memberCount: 1, doneCount: 0 };
      expect(crewRowSubtitle(crew).solo).toBe(crewIsSolo(crew));
    }
  });
});
