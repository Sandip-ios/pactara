import { describe, expect, it } from 'vitest';
import { crewsTab, crewIsFull, discoverySections } from '../crews-page';
import type { DiscoveryCrew } from '../crew-join';
const crew = (id: string, overrides: Partial<DiscoveryCrew> = {}): DiscoveryCrew => ({ id, name: id, about: null, memberCount: 3, limit: 8, isPublic: false, daysPerWeek: 3, crewStreak: 0, ownerFirstName: 'Maya', members: [], requestId: null, requested: false, isMember: false, ...overrides });
describe('new Crews tabs and sections', () => {
  it('defaults to Your crews with at least one membership', () => { expect(crewsTab(null, 1)).toBe('yours'); });
  it('defaults to Find a crew without membership', () => { expect(crewsTab(null, 0)).toBe('find'); });
  it('preserves either explicit session choice regardless of membership', () => { expect(crewsTab('find', 2)).toBe('find'); expect(crewsTab('yours', 0)).toBe('yours'); });
  it('never lists crews the viewer already belongs to', () => { const result = discoverySections([crew('mine', { isMember: true }), crew('public-mine', { isMember: true, isPublic: true }), crew('other')]); expect(result.publicCrews).toEqual([]); expect(result.privateCrews.map(c => c.id)).toEqual(['other']); });
  it('puts full private crews last while keeping each group in its original order', () => { const result = discoverySections([crew('full', { memberCount: 8 }), crew('open1'), crew('public', { isPublic: true, limit: null }), crew('open2'), crew('full2', { memberCount: 9 })]); expect(result.privateCrews.map(c => c.id)).toEqual(['open1', 'open2', 'full', 'full2']); expect(result.publicCrews.map(c => c.id)).toEqual(['public']); });
  it('uses the existing cap, with no cap for public crews', () => { expect(crewIsFull(crew('at-cap', { limit: 8, memberCount: 8 }))).toBe(true); expect(crewIsFull(crew('below', { limit: 8, memberCount: 7 }))).toBe(false); expect(crewIsFull(crew('public', { limit: null, memberCount: 142 }))).toBe(false); });
});
