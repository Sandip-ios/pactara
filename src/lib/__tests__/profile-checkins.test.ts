import { describe, expect, it } from 'vitest';
import { checkInDatePill, checkInTileText, groupCheckInsByMonth, sharedCrewsNote, type ProfileCheckInItem } from '../profile-checkins';
import { parseProfileTab } from '../profile-plans';

const item = (id: string, localDate: string): ProfileCheckInItem => ({ id, groupId: 'g', photoUrl: null, thumbUrl: null, video: false, note: null, activity: null, createdAt: localDate + 'T10:00:00Z', localDate });

describe('profile check-ins tab', () => {
  it('groups newest first by month with the full month count', () => {
    const s = groupCheckInsByMonth([item('a', '2026-11-28'), item('b', '2026-11-03'), item('c', '2026-10-30')], [{ month: '2026-11', count: 8 }, { month: '2026-10', count: 1 }]);
    expect(s.map(x => `${x.label} · ${x.count}`)).toEqual(['NOVEMBER 2026 · 8', 'OCTOBER 2026 · 1']);
    expect(s[0]!.items.map(i => i.id)).toEqual(['a', 'b']);
  });
  it('formats the date pill from the local date', () => { expect(checkInDatePill('2026-11-24')).toBe('Nov 24'); expect(checkInDatePill('2026-01-05')).toBe('Jan 5'); });
  it('words the shared crew note', () => {
    expect(sharedCrewsNote([])).toBeNull();
    expect(sharedCrewsNote([{ name: 'Accountability group 1' }])).toEqual({ lead: 'Check-ins from ', names: 'Accountability group 1', tail: ', the crew you share' });
    expect(sharedCrewsNote([{ name: 'A' }, { name: 'B' }])).toEqual({ lead: 'Check-ins from crews you share: ', names: 'A, B', tail: '' });
  });
  it('text tile falls back from note to activity', () => { expect(checkInTileText({ note: ' ', activity: 'Run' })).toBe('Run'); });
  it('parses tabs including old links', () => {
    expect(parseProfileTab('checkins')).toBe('checkins');
    expect(parseProfileTab('posts')).toBe('posts');
    expect(parseProfileTab('plans')).toBe('workouts');
    expect(parseProfileTab(undefined)).toBeNull();
  });
});
