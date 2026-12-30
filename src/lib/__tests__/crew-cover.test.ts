import { describe, expect, it } from 'vitest';
import { canManageCrewCover, isCrewCoverPath, faceTileLayout, crewCoverDimensions, crewHeaderActions, crewAccessLabel } from '../crew-cover';
describe('crew cover rules', () => {
  const newOwner = { new_version_enabled: true, app_version: 'new' };
  const activeCrew = { kind: 'group', ended_at: null, discoverable: true };
  it('uses Invite only with a lock when discovery is off', () => {
    expect(crewAccessLabel({ ...activeCrew, discoverable: false }, newOwner)).toEqual({ label: 'Invite only', icon: 'lock' });
  });
  it('uses Ask to join with UserPlus for a crew eligible for discovery', () => {
    expect(crewAccessLabel(activeCrew, newOwner)).toEqual({ label: 'Ask to join', icon: 'user-plus' });
  });
  it.each([
    { new_version_enabled: false, app_version: 'new' },
    { new_version_enabled: true, app_version: 'classic' },
    null,
  ])('keeps Invite only when the owner is not on the new version (%j)', owner => {
    expect(crewAccessLabel(activeCrew, owner)).toEqual({ label: 'Invite only', icon: 'lock' });
  });
  it('keeps Invite only for ended crews even with discovery enabled', () => {
    expect(crewAccessLabel({ ...activeCrew, ended_at: '2026-12-08T00:00:00Z' }, newOwner).label).toBe('Invite only');
  });
  it.each(['solo', 'partner'])('never offers Ask to join for %s crews', kind => {
    expect(crewAccessLabel({ ...activeCrew, kind }, newOwner).label).toBe('Invite only');
  });
  it.each([[1, 'single'], [2, 'pair'], [3, 'trio'], [4, 'quad'], [24, 'quad']] as const)('uses the correct face layout for %i members', (count, layout) => expect(faceTileLayout(count)).toBe(layout));
  it('only the current owner may manage covers', () => { expect(canManageCrewCover('owner', 'owner')).toBe(true); expect(canManageCrewCover('member', 'owner')).toBe(false); expect(canManageCrewCover(null, 'owner')).toBe(false); expect(canManageCrewCover('owner', null)).toBe(false); });
  it('rejects paths outside the crew and non-JPEG paths', () => { expect(isCrewCoverPath('abc', 'abc/def.jpg')).toBe(true); expect(isCrewCoverPath('abc', 'def/abc.jpg')).toBe(false); expect(isCrewCoverPath('abc', 'abc/../def.jpg')).toBe(false); expect(isCrewCoverPath('abc', 'abc/def.png')).toBe(false); });
  it('caps width at 1600 without enlarging or distorting', () => { expect(crewCoverDimensions(3200, 2000)).toEqual({ width: 1600, height: 1000 }); expect(crewCoverDimensions(800, 600)).toEqual({ width: 800, height: 600 }); });
  it('Change cover is owner-only and requires a cover', () => {
    expect(crewHeaderActions(true, true, 'group').changeCover).toBe(true);
    expect(crewHeaderActions(false, true, 'group').changeCover).toBe(false);
    expect(crewHeaderActions(true, false, 'group').changeCover).toBe(false);
    expect(crewHeaderActions(true, false, 'group').addCover).toBe(true);
  });
  it('Remove cover is owner-only and requires a cover', () => {
    expect(crewHeaderActions(true, true, 'group').removeCover).toBe(true);
    expect(crewHeaderActions(false, true, 'group').removeCover).toBe(false);
    expect(crewHeaderActions(true, false, 'group').removeCover).toBe(false);
  });
  it('a cover manager gets only the cover controls and stays a normal member otherwise', () => {
    const member = crewHeaderActions(false, true, 'group');
    expect(crewHeaderActions(false, true, 'group', true)).toEqual({ ...member, changeCover: true, removeCover: true });
    expect(crewHeaderActions(false, false, 'group', true)).toEqual({ ...crewHeaderActions(false, false, 'group'), addCover: true });
    expect(member.reportCrew).toBe(true);
  });
  it('Report crew is hidden for owners and offered to crew members', () => {
    expect(crewHeaderActions(true, true, 'group').reportCrew).toBe(false);
    expect(crewHeaderActions(false, true, 'group').reportCrew).toBe(true);
  });
  it('solo headers have no Invite', () => {
    expect(crewHeaderActions(true, false, 'solo').invite).toBe(false);
    expect(crewHeaderActions(true, false, 'partner').invite).toBe(true);
  });
  it('solo headers have no share', () => {
    expect(crewHeaderActions(true, false, 'solo').share).toBe(false);
    expect(crewHeaderActions(true, false, 'partner').share).toBe(true);
  });
});
