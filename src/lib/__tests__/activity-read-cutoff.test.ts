import { describe, expect, it } from 'vitest';
import { ACTIVITY_TAG_READ_CUTOFF, libraryActivityRead, unreadLibraryCount } from '../activity-read-cutoff';

describe('tag and library comment read cutoff', () => {
  it('treats items before the cutoff as read even without a read record', () => {
    expect(ACTIVITY_TAG_READ_CUTOFF).toBe('2026-12-04T00:00:00Z');
    expect(libraryActivityRead('2026-12-03T23:59:59Z', false)).toBe(true);
  });
  it('uses the read record for items at or after the cutoff', () => {
    expect(libraryActivityRead('2026-12-04T00:00:00Z', false)).toBe(false);
    expect(libraryActivityRead('2026-12-05T10:00:00Z', true)).toBe(true);
  });
  it('counts only unread rows toward the badge', () => {
    const rows = [
      { read: libraryActivityRead('2026-11-20T00:00:00Z', false) },
      { read: libraryActivityRead('2026-12-05T00:00:00Z', false) },
      { read: libraryActivityRead('2026-12-06T00:00:00Z', false) },
      { read: libraryActivityRead('2026-12-06T00:00:00Z', true) },
    ];
    expect(unreadLibraryCount(rows)).toBe(2);
  });
});
