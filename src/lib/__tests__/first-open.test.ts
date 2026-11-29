import { describe, expect, it } from 'vitest';
import { availableUsernames, firstOpenSteps, normalizeUsername, savePickedUsername, stepProgress, unfinishedStep, usernameCandidates, validUsername } from '../first-open';

describe('Current-member first-open flow', () => {
  it('prefills lowercase name with accents and spaces removed', async () => {
    expect(normalizeUsername('José Togbe')).toBe('josetogbe');
    expect(normalizeUsername('MÂYA + LÉE!')).toBe('mayalee');
    expect((await availableUsernames('José Togbe', async () => true)).prefill).toBe('josetogbe');
  });
  it('uses the first available variant when the base is taken', async () => {
    const result = await availableUsernames('José Togbe', async name => name !== 'josetogbe');
    expect(result.prefill).toBe('jose.lifts');
    expect(result.suggestions).toEqual(['josetrains', 'jose.t', 'josetogbe1']);
  });
  it('shows three checked available suggestions and falls back to numbers', async () => {
    const checked: string[] = [];
    const free = ['josetogbe', 'josetogbe2', 'josetogbe4', 'josetogbe5'];
    const result = await availableUsernames('José Togbe', async name => { checked.push(name); return free.includes(name); });
    expect(result.suggestions).toEqual(free.slice(1));
    for (const name of result.suggestions) { expect(checked).toContain(name); expect(free).toContain(name); }
  });
  it('rejects short, long and invalid candidates; sanitizes typing', () => {
    for (const name of ['', 'ab', 'x'.repeat(31), 'abc!', 'a b', 'José']) expect(validUsername(name)).toBe(false);
    for (const name of ['abc', 'x'.repeat(30), 'jose.t_1']) expect(validUsername(name)).toBe(true);
    expect(normalizeUsername('JoSE@ -._12')).toBe('jose._12');
    expect(usernameCandidates('A').every(validUsername)).toBe(true);
    expect(usernameCandidates('x'.repeat(60)).every(validUsername)).toBe(true);
  });
  it('treats a unique race as taken, not a generic error', async () => {
    expect(await savePickedUsername(async () => ({ error: { code: '23505', message: 'unique' } }))).toBe('taken');
    expect(await savePickedUsername(async () => ({ error: null }))).toBe('saved');
    await expect(savePickedUsername(async () => ({ error: { code: '42501', message: 'denied' } }))).rejects.toThrow('Could not save');
  });
  it('skips username for members who already have one', () => {
    expect(firstOpenSteps('jose')).toEqual(['whats-new']);
    expect(unfinishedStep(null, 'jose')).toBe('whats-new');
    expect(unfinishedStep('seen', 'jose')).toBeNull();
  });
  it('resumes at the first unfinished persisted step on relaunch', () => {
    expect(unfinishedStep(null, null)).toBe('whats-new');
    expect(unfinishedStep('2026-11-29T02:08:00Z', null)).toBe('username');
    expect(unfinishedStep('2026-11-29T02:08:00Z', 'jose')).toBeNull();
  });
  it('uses half/full progress for two steps and full for one', () => {
    expect(stepProgress('whats-new', firstOpenSteps(null))).toBe(0.5);
    expect(stepProgress('username', firstOpenSteps(null))).toBe(1);
    expect(stepProgress('whats-new', firstOpenSteps('jose'))).toBe(1);
  });
});
