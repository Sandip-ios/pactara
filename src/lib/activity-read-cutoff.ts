/**
 * Tags and library-post comments only started tracking read state in this release.
 * Anything created before this moment counts as read, so members aren't greeted by
 * weeks of old tags and comments marked NEW (or a lit badge) on their first visit.
 * Newer items use notification_reads like every other Activity row.
 */
export const ACTIVITY_TAG_READ_CUTOFF = '2026-12-04T00:00:00Z';

export function libraryActivityRead(createdAt: string, markedRead: boolean): boolean {
  return markedRead || Date.parse(createdAt) < Date.parse(ACTIVITY_TAG_READ_CUTOFF);
}

/** Unread rows that count toward the Activity indicator and app icon badge. */
export function unreadLibraryCount(rows: { read: boolean }[]): number {
  return rows.filter((row) => !row.read).length;
}
