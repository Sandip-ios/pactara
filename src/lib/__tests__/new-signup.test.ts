import { describe, expect, it } from 'vitest';
import { ageBand, canContinueInviteStep, canCreateAccount, inviteContinueLabel, inviteStepSubtitle, isNewSignupResume, MIN_INVITED_FRIENDS, nextSignupStep, pactDays, previousSignupStep, resumeSignupStep, sampleCheckInName, showPasswordError, signupErrorKind, signupProgress, signupProgressPercent, signupSteps, validSignupEmail } from '../new-signup';

const today = new Date(2026, 10, 29);
describe('new signup age bands', () => {
  it('turns 13 on the birthday itself', () => {
    expect(ageBand({ year: 2013, month: 11, day: 30 }, today)).toBe('under13');
    expect(ageBand({ year: 2013, month: 11, day: 29 }, today)).toBe('teen');
  });
  it('turns 18 on the birthday itself', () => {
    expect(ageBand({ year: 2008, month: 11, day: 30 }, today)).toBe('teen');
    expect(ageBand({ year: 2008, month: 11, day: 29 }, today)).toBe('adult');
  });
});
describe('new signup steps', () => {
  it('adults pick privacy, teens see the private screen instead', () => {
    expect(signupSteps('adult')).toEqual(['name', 'username', 'birthday', 'privacy', 'account', 'photo', 'plan']);
    expect(signupSteps('teen')).toEqual(['name', 'username', 'birthday', 'teen', 'account', 'photo', 'plan']);
  });
  it('progress counts the real position', () => {
    expect(signupProgress('name', null)).toEqual({ index: 1, total: 7 });
    expect(signupProgress('account', 'teen')).toEqual({ index: 5, total: 7 });
  });
  it('birthday branches by age and under 13 goes back to birthday', () => {
    expect(nextSignupStep('birthday', 'under13')).toBe('too-young');
    expect(nextSignupStep('birthday', 'teen')).toBe('teen');
    expect(nextSignupStep('birthday', 'adult')).toBe('privacy');
    expect(nextSignupStep('teen', 'teen')).toBe('account');
    expect(previousSignupStep('too-young', 'under13')).toBe('birthday');
    expect(previousSignupStep('account', 'teen')).toBe('teen');
  });
});
describe('email and password', () => {
  it('needs a valid email and 8+ characters', () => {
    expect(validSignupEmail('a@b.co')).toBe(true);
    expect(validSignupEmail('a@b')).toBe(false);
    expect(canCreateAccount('a@b.co', '1234567', null, false)).toBe(false);
    expect(canCreateAccount('a@b.co', '12345678', null, false)).toBe(true);
  });
  it('stays disabled until a used email changes', () => {
    expect(canCreateAccount('A@b.co', '12345678', 'a@b.co', false)).toBe(false);
    expect(canCreateAccount('c@b.co', '12345678', 'a@b.co', false)).toBe(true);
  });
  it('shows the short-password error only after blur or a Continue attempt', () => {
    expect(showPasswordError('abc', false)).toBe(false);
    expect(showPasswordError('abc', true)).toBe(true);
    expect(showPasswordError('abcdefgh', true)).toBe(false);
  });
  it('maps sign-up errors', () => {
    expect(signupErrorKind({ code: 'user_already_exists', message: 'User already registered' })).toBe('email-used');
    expect(signupErrorKind({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' })).toBe('offline');
    expect(signupErrorKind(new Error('x'), false)).toBe('offline');
    expect(signupErrorKind(new Error('boom'))).toBe('other');
  });
});
describe('part 1B: crew path', () => {
  it('counts the Start a crew steps for people who were not invited', () => {
    expect(signupSteps('adult', 'crew')).toEqual(['name', 'username', 'birthday', 'privacy', 'account', 'photo', 'plan', 'method', 'crew-name', 'pact', 'members', 'invite', 'notify']);
    expect(signupProgress('method', 'adult', 'crew')).toEqual({ index: 8, total: 13 });
    expect(signupProgress('notify', 'teen', 'crew')).toEqual({ index: 13, total: 13 });
    expect(signupSteps('teen', 'crew')[3]).toBe('teen');
  });
  it('sends everyone from Photo to the plan setup, and only the crew path on to Method', () => {
    expect(signupProgress('photo', 'adult', 'invited')).toEqual({ index: 6, total: 7 });
    for (const path of ['invited', 'crew'] as const) for (const band of ['adult', 'teen'] as const) expect(nextSignupStep('photo', band, path)).toBe('plan');
    // Finished or skipped, the plan leads to the crew step; an invitee has nothing after it (Home).
    expect(nextSignupStep('plan', 'adult', 'crew')).toBe('method');
    expect(nextSignupStep('plan', 'teen', 'crew')).toBe('method');
    expect(nextSignupStep('plan', 'adult', 'invited')).toBe('plan');
    expect(nextSignupStep('plan', 'teen', 'invited')).toBe('plan');
  });
  it('moves through the crew steps in order', () => {
    expect(nextSignupStep('photo', 'adult', 'crew')).toBe('plan');
    expect(nextSignupStep('pact', 'adult', 'crew')).toBe('members');
    expect(previousSignupStep('crew-name', 'adult', 'crew')).toBe('method');
    expect(previousSignupStep('notify', 'adult', 'crew')).toBe('invite');
  });
  it('resumes on the saved step, or Method when the crew is missing', () => {
    expect(resumeSignupStep('new-photo', false)).toBe('photo');
    expect(resumeSignupStep('new-plan', false)).toBe('plan');
    // A resume saved before the plan setup existed still lands on Method.
    expect(resumeSignupStep('new-method', false)).toBe('method');
    expect(isNewSignupResume('new-plan')).toBe(true);
    expect(resumeSignupStep('new-pact', false)).toBe('pact');
    expect(resumeSignupStep('new-invite', true)).toBe('invite');
    expect(resumeSignupStep('new-invite', false)).toBe('method');
    expect(resumeSignupStep('new-account', true)).toBeNull();
    expect(resumeSignupStep('invite', true)).toBeNull();
    expect(isNewSignupResume('new-notify')).toBe(true);
    expect(isNewSignupResume('password')).toBe(false);
  });
  it('resolves the pact length', () => {
    expect(pactDays(30, '')).toBe(30);
    expect(pactDays(90, '5')).toBe(90);
    expect(pactDays('custom', '45')).toBe(45);
    expect(pactDays('custom', '365')).toBe(365);
    expect(pactDays('custom', '0')).toBeNull();
    expect(pactDays('custom', '366')).toBeNull();
    expect(pactDays('custom', '')).toBeNull();
    expect(pactDays('custom', '4.5')).toBeNull();
  });
  it('words the invite button and sample notification', () => {
    expect(inviteContinueLabel(0)).toBe('Continue');
    expect(inviteContinueLabel(2)).toBe('Continue (2 invited)');
    expect(sampleCheckInName([])).toBe('Kemi');
    expect(sampleCheckInName(['Ama Owusu', 'Ben'])).toBe('Ama');
  });
});
describe('"Build your crew" invite minimum', () => {
  it('unlocks Continue after one invited person', () => {
    expect(MIN_INVITED_FRIENDS).toBe(1);
    expect(canContinueInviteStep(0)).toBe(false);
    expect(canContinueInviteStep(1)).toBe(true);
    expect(canContinueInviteStep(8)).toBe(true);
  });
  it('words the subtitle without an em dash', () => {
    expect(inviteStepSubtitle(1, 8)).toBe(
      '1 of 8 added. Add at least one friend to keep you on track.',
    );
    expect(inviteStepSubtitle(0, 8)).toBe(
      '0 of 8 added. Add at least one friend to keep you on track.',
    );
    expect(inviteStepSubtitle(1, 8)).not.toContain('—');
  });
});
describe('the one signup bar', () => {
  it('puts every step where the scale says', () => {
    expect(signupProgressPercent('photo', 'adult', 'crew')).toBe(32);
    expect(signupProgressPercent('plan', 'adult', 'crew')).toBe(38);
    expect(signupProgressPercent('method', 'adult', 'crew')).toBe(94);
    expect(signupProgressPercent('notify', 'adult', 'crew')).toBe(100);
    // Name, username, birthday, privacy and account spread evenly below Photo.
    const before = (['name', 'username', 'birthday', 'privacy', 'account'] as const).map(s => signupProgressPercent(s, 'adult', 'crew'));
    expect(before.map(p => Math.round(p * 100) / 100)).toEqual([5.33, 10.67, 16, 21.33, 26.67]);
    expect(signupProgressPercent('teen', 'teen', 'invited')).toBeCloseTo(21.33, 2);
  });
  it('never goes backward through the whole signup', () => {
    for (const band of ['adult', 'teen'] as const) for (const path of ['invited', 'crew'] as const) {
      const percents = signupSteps(band, path).map(s => signupProgressPercent(s, band, path));
      for (let i = 1; i < percents.length; i++) expect(percents[i]!).toBeGreaterThan(percents[i - 1]!);
      expect(Math.max(...percents)).toBeLessThanOrEqual(100);
    }
  });
});
