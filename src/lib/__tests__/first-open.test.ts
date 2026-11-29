import { describe, expect, it, vi } from 'vitest';
import { allSetIsPrivate, firstOpenHome, nextFirstOpenScreen, availableUsernames, firstOpenSteps, normalizeUsername, refreshFirstOpenSteps, savePickedUsername, stepProgress, unfinishedStep, usernameCandidates, validUsername } from '../first-open';

describe('All set final screen', () => {
  it.each(['whats-new', 'username', 'birthday', 'privacy'] as const)('ends on All set after final applicable %s', step => {
    expect(nextFirstOpenScreen(step, ['whats-new', ...(step === 'whats-new' ? [] : [step])])).toBe('all-set');
  });
  it('continues through applicable steps before All set', () => {
    const steps = refreshFirstOpenSteps(['whats-new', 'username', 'birthday'], '1991-06-12', null);
    expect(nextFirstOpenScreen('whats-new', steps)).toBe('username');
    expect(nextFirstOpenScreen('username', steps)).toBe('birthday');
    expect(nextFirstOpenScreen('birthday', steps)).toBe('privacy');
    expect(nextFirstOpenScreen('privacy', refreshFirstOpenSteps(steps, '1991-06-12', 'saved'))).toBe('all-set');
  });
  it('Go to Home replaces the current location', () => {
    const navigate = vi.fn();
    firstOpenHome(navigate);
    expect(navigate).toHaveBeenCalledExactlyOnceWith({ to: '/home', replace: true });
  });
  it('does not resume All set when every saved step is done', () => {
    expect(unfinishedStep('seen', 'member', '1991-06-12', 'saved')).toBeNull();
  });
  it('uses current privacy and always keeps teens private', () => {
    expect(allSetIsPrivate(false, '1991-06-12')).toBe(false);
    expect(allSetIsPrivate(true, '1991-06-12')).toBe(true);
    expect(allSetIsPrivate(false, '2010-06-12')).toBe(true);
  });
});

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
    expect(firstOpenSteps('jose', '1991-06-12', 'chosen')).toEqual(['whats-new']);
    expect(unfinishedStep(null, 'jose', '1991-06-12', 'chosen')).toBe('whats-new');
    expect(unfinishedStep('seen', 'jose', '1991-06-12', 'chosen')).toBeNull();
  });
  it('resumes at the first unfinished persisted step on relaunch', () => {
    expect(unfinishedStep(null, null, '1991-06-12', 'chosen')).toBe('whats-new');
    expect(unfinishedStep('2026-11-29T02:08:00Z', null, '1991-06-12', 'chosen')).toBe('username');
    expect(unfinishedStep('2026-11-29T02:08:00Z', 'jose', '1991-06-12', 'chosen')).toBeNull();
  });
  it('uses half/full progress for two steps and full for one', () => {
    expect(stepProgress('whats-new', firstOpenSteps(null, '1991-06-12', 'chosen'))).toBe(0.5);
    expect(stepProgress('username', firstOpenSteps(null, '1991-06-12', 'chosen'))).toBe(1);
    expect(stepProgress('whats-new', firstOpenSteps('jose', '1991-06-12', 'chosen'))).toBe(1);
  });
});


describe('Birthday first-open step', () => {
  it('includes birthday only when null, after username if needed', () => {
    expect(firstOpenSteps(null, null, 'chosen')).toEqual(['whats-new', 'username', 'birthday']);
    expect(firstOpenSteps('jose', null, 'chosen')).toEqual(['whats-new', 'birthday']);
    expect(firstOpenSteps(null, '1991-06-12', 'chosen')).toEqual(['whats-new', 'username']);
    expect(firstOpenSteps('jose', '1991-06-12', 'chosen')).toEqual(['whats-new']);
  });
  it('resumes from persisted fields through birthday and finishes after saving', () => {
    expect(unfinishedStep(null, null, null, 'chosen')).toBe('whats-new');
    expect(unfinishedStep('seen', null, null, 'chosen')).toBe('username');
    expect(unfinishedStep('seen', 'jose', null, 'chosen')).toBe('birthday');
    expect(unfinishedStep('seen', 'jose', '1991-06-12', 'chosen')).toBeNull();
  });
  it('uses thirds with username, halves without it and full on birthday', () => {
    const three = firstOpenSteps(null, null, 'chosen');
    expect(stepProgress('whats-new', three)).toBe(1 / 3);
    expect(stepProgress('username', three)).toBe(2 / 3);
    expect(stepProgress('birthday', three)).toBe(1);
    const two = firstOpenSteps('jose', null, 'chosen');
    expect(stepProgress('whats-new', two)).toBe(.5);
    expect(stepProgress('birthday', two)).toBe(1);
    expect(three[three.indexOf('birthday') - 1]).toBe('username');
    expect(two[two.indexOf('birthday') - 1]).toBe('whats-new');
  });
});


describe('Privacy first-open step', () => {
  const today = new Date(2026, 10, 29);
  it('includes privacy for an adult who has not chosen', () => {
    expect(firstOpenSteps('member', '1991-06-12', null, today)).toEqual(['whats-new', 'privacy']);
    expect(unfinishedStep('seen', 'member', '1991-06-12', null)).toBe('privacy');
  });
  it('skips privacy under 18', () => {
    expect(firstOpenSteps('member', '2010-06-12', null, today)).toEqual(['whats-new']);
    expect(unfinishedStep('seen', 'member', '2010-06-12', null)).toBeNull();
  });
  it('skips privacy when already chosen', () => {
    expect(firstOpenSteps('member', '1991-06-12', 'chosen', today)).toEqual(['whats-new']);
    expect(unfinishedStep('seen', 'member', '1991-06-12', 'chosen')).toBeNull();
  });
  it('re-evaluates an in-flow birthday picked as 16 and retains Back history', () => {
    const steps = firstOpenSteps(null, null, null, today);
    expect(steps).toEqual(['whats-new', 'username', 'birthday']);
    expect(refreshFirstOpenSteps(steps, '2010-06-12', null, today)).toEqual(steps);
    expect(refreshFirstOpenSteps([...steps, 'privacy'], '2010-06-12', null, today)).toEqual(steps);
  });
  it('adds privacy after an adult birthday save and includes it in progress', () => {
    const steps = refreshFirstOpenSteps(firstOpenSteps(null, null, null, today), '1991-06-12', null, today);
    expect(steps).toEqual(['whats-new', 'username', 'birthday', 'privacy']);
    expect(stepProgress('birthday', steps)).toBe(.75);
    expect(stepProgress('privacy', steps)).toBe(1);
    expect(steps[steps.indexOf('privacy') - 1]).toBe('birthday');
  });
  it('includes the step on the eighteenth birthday', () => {
    expect(firstOpenSteps('member', '2008-11-29', null, today)).toContain('privacy');
    expect(firstOpenSteps('member', '2008-11-30', null, today)).not.toContain('privacy');
  });
});
