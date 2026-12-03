import { describe, expect, it } from 'vitest';
import { ACTIVITY_BADGES, activityRowSection, groupActivityRows, type ActivityRow } from '../activity-groups';
import type { ActivityDeepLinkKind } from '../activity-deeplink';

const now = new Date('2026-11-26T12:00:00Z');
function row(key: string, actorId: string, overrides: Partial<ActivityRow> = {}): ActivityRow {
  return {
    key, kind: 'reaction', actorId, name: actorId.toUpperCase(), avatar: `${actorId}.jpg`, text: 'reacted 💪 to your check-in',
    createdAt: `2026-11-26T11:${key === 'late' ? '00' : '30'}:00Z`, read: true, groupId: 'crew', groupName: 'FitFam',
    postId: 'post-1', commentId: null, targetId: null, media: `${key}.jpg`, mediaKind: 'image', canFollow: false,
    canCheckIn: false, relationship: 'none', ...overrides,
  };
}

describe('new-version Activity grouping', () => {
  it('groups two people on one check-in, using the latest target and unread union', () => {
    const result = groupActivityRows([
      row('old', 'maya', { createdAt: '2026-11-26T10:00:00Z', read: true }),
      row('new', 'alex', { createdAt: '2026-11-26T11:00:00Z', read: false }),
    ], now);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ key: 'group:new|old', groupText: 'ALEX and MAYA reacted to your check-in', read: false, media: 'new.jpg' });
    expect(result[0]?.actors.map(actor => actor.id)).toEqual(['alex', 'maya']);
  });

  it('uses A and N others for three commenters', () => {
    const result = groupActivityRows(['a', 'b', 'c'].map((id, index) => row(id, id, { kind: 'comment', commentId: `comment-${id}`, createdAt: `2026-11-26T11:0${index}:00Z` })), now);
    expect(result[0]?.groupText).toBe('C and 2 others commented on your check-in');
    expect(result[0]?.commentId).toBe('comment-c');
  });

  it('groups one person across several of my check-ins and opens the latest', () => {
    const result = groupActivityRows([
      row('old', 'maya', { postId: 'post-old', createdAt: '2026-11-26T09:00:00Z' }),
      row('new', 'maya', { postId: 'post-new', createdAt: '2026-11-26T11:00:00Z' }),
    ], now);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ groupKind: 'posts', groupText: 'MAYA reacted to 2 of your check-ins', postId: 'post-new', media: 'new.jpg' });
  });

  it('targets the latest comment for a per-person multi-post group', () => {
    const result = groupActivityRows([
      row('old', 'maya', { kind: 'comment', text: 'commented on your check-in', postId: 'post-old', commentId: 'old-comment', createdAt: '2026-11-26T09:00:00Z' }),
      row('new', 'maya', { kind: 'comment', text: 'commented on your check-in', postId: 'post-new', commentId: 'new-comment', createdAt: '2026-11-26T11:00:00Z' }),
    ], now);
    expect(result[0]).toMatchObject({ groupText: 'MAYA commented on 2 of your check-ins', postId: 'post-new', commentId: 'new-comment' });
  });

  it('groups check-ins only within one crew and local day', () => {
    const result = groupActivityRows([
      row('a', 'a', { kind: 'checkin', text: 'checked in', postId: 'post-a', createdAt: '2026-11-26T11:00:00Z' }),
      row('b', 'b', { kind: 'checkin', text: 'checked in', postId: 'post-b', createdAt: '2026-11-26T10:00:00Z' }),
      row('c', 'c', { kind: 'checkin', text: 'checked in', postId: 'post-c', groupId: 'other', createdAt: '2026-11-26T09:00:00Z' }),
    ], now);
    expect(result).toHaveLength(2);
    expect(result[0]?.groupText).toBe('A and B checked in');
  });

  it('groups joins and pact signatures by crew and local day with crew destinations intact', () => {
    const result = groupActivityRows([
      row('join-a', 'a', { kind: 'join', text: 'joined FitFam', postId: null, createdAt: '2026-11-26T11:00:00Z' }),
      row('join-b', 'b', { kind: 'join', text: 'joined FitFam', postId: null, createdAt: '2026-11-26T10:00:00Z' }),
      row('pact-a', 'a', { kind: 'pact_signed', text: 'made the pact in FitFam', postId: null, createdAt: '2026-11-25T11:00:00Z' }),
      row('pact-b', 'b', { kind: 'pact_signed', text: 'made the pact in FitFam', postId: null, createdAt: '2026-11-25T10:00:00Z' }),
      row('pact-c', 'c', { kind: 'pact_signed', text: 'made the pact in FitFam', postId: null, groupId: 'other', groupName: 'Other', createdAt: '2026-11-25T09:00:00Z' }),
    ], now);
    expect(result.map(item => item.groupText)).toEqual(['A and B joined FitFam', 'A and B made the pact in FitFam', null]);
    expect(result[0]).toMatchObject({ kind: 'join', groupId: 'crew' });
    expect(result[1]).toMatchObject({ kind: 'pact_signed', groupId: 'crew' });
  });

  it('groups follows into a followers-list row with no single-target action', () => {
    const result = groupActivityRows([
      row('a', 'a', { kind: 'follow', text: 'started following you', postId: null, canFollow: true }),
      row('b', 'b', { kind: 'follow', text: 'started following you', postId: null, canFollow: true }),
    ], now);
    expect(result[0]).toMatchObject({ groupText: 'A and B started following you', canFollow: false, groupKind: 'people' });
  });

  it('never crosses sections or groups single-target request and reminder rows', () => {
    const result = groupActivityRows([
      row('request-a', 'a', { kind: 'crew_request', postId: null }),
      row('request-b', 'b', { kind: 'crew_request', postId: null }),
      row('follow-a', 'a', { kind: 'follow', postId: null, createdAt: '2026-11-20T11:00:00Z' }),
      row('follow-b', 'b', { kind: 'follow', postId: null }),
    ], now);
    expect(result).toHaveLength(4);
    expect(result.every(item => !item.grouped)).toBe(true);
  });

  it('does not combine repeated comments by one person on one check-in', () => {
    const result = groupActivityRows([
      row('a', 'maya', { kind: 'comment', text: 'commented on your check-in', commentId: 'one' }),
      row('b', 'maya', { kind: 'comment', text: 'commented on your check-in', commentId: 'two' }),
    ], now);
    expect(result).toHaveLength(2);
  });
});

describe('Activity NEW section, messages and badges', () => {
  it('never merges a new row with an old one, and groups inside NEW separately', () => {
    const result = groupActivityRows([
      row('n1', 'maya', { isNew: true, createdAt: '2026-11-26T11:10:00Z' }),
      row('n2', 'alex', { isNew: true, createdAt: '2026-11-26T11:20:00Z' }),
      row('o1', 'sam', { createdAt: '2026-11-26T10:00:00Z' }),
    ], now);
    expect(result).toHaveLength(2);
    expect(result[0]).toMatchObject({ key: 'group:n2|n1', isNew: true });
    expect(result[1]).toMatchObject({ key: 'o1', grouped: false });
    expect(activityRowSection(result[0]!, now)).toBe('NEW');
    expect(activityRowSection(result[1]!, now)).toBe('TODAY');
  });

  const msg = (key: string, actorId: string, groupId: string, minute: number, overrides: Partial<ActivityRow> = {}) =>
    row(key, actorId, { kind: 'message', groupId, groupName: groupId === 'crew' ? 'FitFam' : 'Runners', postId: null, media: null, text: 'sent a message', createdAt: `2026-11-26T11:${String(minute).padStart(2, '0')}:00Z`, ...overrides });

  it('groups messages per crew per section with sender and message counts', () => {
    const result = groupActivityRows([
      msg('a', 'maya', 'crew', 1), msg('b', 'alex', 'crew', 2), msg('c', 'sam', 'crew', 3), msg('d', 'sam', 'crew', 4),
      msg('e', 'maya', 'run', 5), msg('f', 'maya', 'run', 6),
      msg('g', 'jo', 'run', 7, { isNew: true }),
    ], now);
    const texts = result.map(r => r.grouped ? r.groupText : `${r.name} ${r.text}`);
    expect(texts).toEqual([
      'JO sent a message in Runners',
      'MAYA sent 2 messages in Runners',
      'SAM and 2 others sent 4 messages in FitFam',
    ]);
    expect(result[2]?.key).toBe('group:d|c|b|a');
  });

  it('has a badge decision for every Activity kind', () => {
    const kinds: ActivityDeepLinkKind[] = ['comment', 'reply', 'comment_like', 'reaction', 'checkin', 'nudge', 'reminder', 'crew_request', 'crew_approved', 'pact_signed', 'pact_restart', 'pact_complete', 'join', 'milestone', 'follow', 'follow_request', 'follow_accepted', 'message', 'plan_invite', 'tag', 'post_comment'];
    expect(Object.keys(ACTIVITY_BADGES).sort()).toEqual([...kinds].sort());
    expect(ACTIVITY_BADGES.message).toEqual({ color: '#7C3AED', icon: 'message', filled: true });
    expect(ACTIVITY_BADGES.comment_like).toEqual({ color: '#EF4444', icon: 'heart', filled: true });
    expect(ACTIVITY_BADGES.checkin?.color).toBe('#22C55E');
    expect(ACTIVITY_BADGES.follow_accepted?.icon).toBe('check');
    for (const k of ['reminder', 'crew_approved', 'pact_complete'] as const) expect(ACTIVITY_BADGES[k]).toBeNull();
  });
});
