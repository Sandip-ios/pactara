import { describe, expect, it } from 'vitest';
import { canManageCrewCover, isCrewCoverPath, faceTileLayout, crewCoverDimensions, crewHeaderActions } from '../crew-cover';
describe('crew cover rules', () => {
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
