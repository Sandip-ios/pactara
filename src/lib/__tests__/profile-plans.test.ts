import { describe, expect, it } from 'vitest';
import { distinctPlanStarters, profilePlanPriority, profilePlanStatus, parseProfileTab, profileMealPlanStatus, profileSections } from '../profile-plans';

const run = { status: 'active', current_week: 3, paused_at: null, completed_at: null };
describe('profile plan status', () => {
  it('uses stored week for current and paused active runs', () => {
    expect(profilePlanStatus(run)).toEqual({ state: 'current', week: 3 });
    expect(profilePlanStatus({ ...run, current_week: 4, paused_at: '2026-11-01T00:00:00Z' })).toEqual({ state: 'paused', week: 4 });
  });
  it('completed status, not week or pause, detects finished', () => {
    expect(profilePlanStatus({ ...run, status: 'completed', completed_at: '2026-10-15T00:00:00Z' })).toEqual({ state: 'finished', finishedAt: '2026-10-15T00:00:00Z' });
    expect(profilePlanStatus({ ...run, current_week: 8 }).state).toBe('current');
  });
  it('stopped is ended even with an old pause, omitting an unknown week', () => {
    expect(profilePlanStatus({ ...run, status: 'stopped', current_week: 2, paused_at: '2026-11-01' })).toEqual({ state: 'ended', endedWeek: 2 });
    expect(profilePlanStatus({ ...run, status: 'stopped', current_week: null })).toEqual({ state: 'ended' });
  });
  it('prioritizes both current and paused before history', () => {
    expect(['current', 'paused', 'finished', 'ended'].map(s => profilePlanPriority(s as 'current' | 'paused' | 'finished' | 'ended'))).toEqual([0, 0, 1, 1]);
  });
  it('counts distinct people per plan across repeat runs', () => {
    expect([...distinctPlanStarters([{ plan_id: 'a', user_id: 'one' }, { plan_id: 'a', user_id: 'one' }, { plan_id: 'a', user_id: 'two' }, { plan_id: 'b', user_id: 'one' }])]).toEqual([['a', 2], ['b', 1]]);
  });
});

describe('combined profile tabs', () => {
  it('maps old Plans links to Workouts', () => {
    expect(parseProfileTab('plans')).toBe('workouts');
    expect(['checkins', 'posts', 'workouts', 'meals'].map(parseProfileTab)).toEqual(['checkins', 'posts', 'workouts', 'meals']);
    expect(parseProfileTab('unknown')).toBeNull();
  });
  it('maps the current meal plan to the same repeating local week as its page', () => {
    expect(profileMealPlanStatus('2026-11-23', '2026-11-29', 4)).toEqual({ state: 'current', week: 1 });
    expect(profileMealPlanStatus('2026-11-23', '2026-11-30', 4)).toEqual({ state: 'current', week: 2 });
    expect(profileMealPlanStatus('2026-11-23', '2026-12-21', 4)).toEqual({ state: 'current', week: 1 });
    expect(profileMealPlanStatus('2026-11-30', '2026-11-29', 4).week).toBe(1);
  });
  it('waits for both sections and hides zero-item sections', () => {
    expect(profileSections([1], undefined)).toEqual({ ready: false, plans: false, items: false, empty: false });
    expect(profileSections(undefined, [1])).toEqual({ ready: false, plans: false, items: false, empty: false });
    expect(profileSections([], [])).toEqual({ ready: true, plans: false, items: false, empty: true });
    expect(profileSections([1], [])).toEqual({ ready: true, plans: true, items: false, empty: false });
    expect(profileSections([], [1])).toEqual({ ready: true, plans: false, items: true, empty: false });
    expect(profileSections([1], [1])).toEqual({ ready: true, plans: true, items: true, empty: false });
  });
});
