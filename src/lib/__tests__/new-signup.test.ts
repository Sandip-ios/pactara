import { describe, expect, it } from 'vitest';
import { ageBand, canContinueInviteStep, canCreateAccount, inviteContinueLabel, inviteStepSubtitle, isNewSignupResume, MIN_INVITED_FRIENDS, nextSignupStep, pactDays, previousSignupStep, resumeSignupStep, sampleCheckInName, showPasswordError, signupErrorKind, signupProgress, signupSteps, validSignupEmail } from '../new-signup';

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
    expect(signupSteps('adult')).toEqual(['name', 'username', 'birthday', 'privacy', 'account', 'photo']);
    expect(signupSteps('teen')).toEqual(['name', 'username', 'birthday', 'teen', 'account', 'photo']);
  });
  it('progress counts the real position', () => {
    expect(signupProgress('name', null)).toEqual({ index: 1, total: 6 });
    expect(signupProgress('account', 'teen')).toEqual({ index: 5, total: 6 });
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
    expect(signupSteps('adult', 'crew')).toEqual(['name', 'username', 'birthday', 'privacy', 'account', 'photo', 'method', 'crew-name', 'pact', 'members', 'invite', 'notify']);
    expect(signupProgress('method', 'adult', 'crew')).toEqual({ index: 7, total: 12 });
    expect(signupProgress('notify', 'teen', 'crew')).toEqual({ index: 12, total: 12 });
    expect(signupSteps('teen', 'crew')[3]).toBe('teen');
  });
  it('keeps invitees ending at Photo', () => {
    expect(signupProgress('photo', 'adult', 'invited')).toEqual({ index: 6, total: 6 });
  });
  it('moves through the crew steps in order', () => {
    expect(nextSignupStep('photo', 'adult', 'crew')).toBe('method');
    expect(nextSignupStep('pact', 'adult', 'crew')).toBe('members');
    expect(previousSignupStep('crew-name', 'adult', 'crew')).toBe('method');
    expect(previousSignupStep('notify', 'adult', 'crew')).toBe('invite');
  });
  it('resumes on the saved step, or Method when the crew is missing', () => {
    expect(resumeSignupStep('new-photo', false)).toBe('photo');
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
      '1 of 8 added · Add at least 1. Accountability works better with witnesses.',
    );
    expect(inviteStepSubtitle(0, 8)).toBe(
      '0 of 8 added · Add at least 1. Accountability works better with witnesses.',
    );
    expect(inviteStepSubtitle(1, 8)).not.toContain('—');
  });
});
