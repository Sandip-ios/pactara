import { describe, expect, it } from 'vitest';
import { postCrewIsLive } from '../post-crew-live';

describe('postCrewIsLive', () => {
  it('accepts solo posts, which have no crew to end', () => expect(postCrewIsLive({ group_id: null, groups: null })).toBe(true));
  it('accepts posts in an active crew', () => expect(postCrewIsLive({ group_id: 'g', groups: { ended_at: null } })).toBe(true));
  it('rejects posts in an ended crew', () => expect(postCrewIsLive({ group_id: 'g', groups: { ended_at: '2026-01-01' } })).toBe(false));
  it('rejects crew posts whose crew is unreadable, and missing posts', () => {
    expect(postCrewIsLive({ group_id: 'g', groups: null })).toBe(false);
    expect(postCrewIsLive(null)).toBe(false);
  });
});
