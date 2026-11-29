import { describe, expect, it, vi } from 'vitest';
import { birthdayAge, birthdayBounds, birthdayCanContinue, birthdayISO, clampBirthday, daysInMonth, initialBirthday, saveBirthdayAndContinue } from '../birthday';

const today = new Date(2026, 10, 29);
describe('Birthday date wheels', () => {
  it('starts on January 1 exactly 25 years before this year', () => {
    expect(initialBirthday(today)).toEqual({ year: 2001, month: 1, day: 1 });
  });
  it('offers this year minus 100 through this year minus 13', () => {
    expect(birthdayBounds(today)).toEqual({ minYear: 1926, max: { year: 2013, month: 11, day: 29 } });
    expect(clampBirthday({ year: 1900, month: 1, day: 1 }, today).year).toBe(1926);
  });
  it('clamps every later date to exactly 13 years ago today', () => {
    const value = clampBirthday({ year: 2026, month: 12, day: 31 }, today);
    expect(value).toEqual({ year: 2013, month: 11, day: 29 });
    expect(birthdayAge(value, today)).toBe(13);
    expect(clampBirthday({ year: 2013, month: 11, day: 30 }, today).day).toBe(29);
  });
  it('clamps a leap-day cutoff to February 28 in a non-leap birth year', () => {
    const leapToday = new Date(2028, 1, 29);
    expect(birthdayBounds(leapToday).max).toEqual({ year: 2015, month: 2, day: 28 });
    expect(clampBirthday({ year: 2015, month: 2, day: 29 }, leapToday)).toEqual({ year: 2015, month: 2, day: 28 });
  });
  it('supports leap births and clamps the day when month or year changes', () => {
    expect(daysInMonth(2000, 2)).toBe(29);
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(clampBirthday({ year: 2000, month: 2, day: 31 }, today).day).toBe(29);
    expect(clampBirthday({ year: 2001, month: 2, day: 29 }, today).day).toBe(28);
    expect(clampBirthday({ year: 2000, month: 4, day: 31 }, today).day).toBe(30);
  });
  it('computes live age without UTC date shifts', () => {
    expect(birthdayAge({ year: 1991, month: 11, day: 29 }, today)).toBe(35);
    expect(birthdayAge({ year: 1991, month: 11, day: 30 }, today)).toBe(34);
    expect(birthdayISO({ year: 1991, month: 6, day: 12 })).toBe('1991-06-12');
  });
  it('keeps Continue disabled until a wheel moves and while saving', () => {
    expect(birthdayCanContinue(false, false)).toBe(false);
    expect(birthdayCanContinue(true, false)).toBe(true);
    expect(birthdayCanContinue(true, true)).toBe(false);
  });
  it('never saves an untouched starting date', async () => {
    const save = vi.fn(async () => ({ error: null }));
    const next = vi.fn(async () => {});
    await saveBirthdayAndContinue(false, save, next);
    expect(save).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
  });
  it('navigates only after a successful birthday save', async () => {
    const calls: string[] = [];
    await saveBirthdayAndContinue(true, async () => { calls.push('saved'); return { error: null }; }, async () => { calls.push('next'); });
    expect(calls).toEqual(['saved', 'next']);
  });
  it('stays on the step when the profile write fails', async () => {
    const next = vi.fn(async () => {});
    await expect(saveBirthdayAndContinue(true, async () => ({ error: { message: 'offline' } }), next)).rejects.toThrow('Could not save your birthday');
    expect(next).not.toHaveBeenCalled();
  });
});