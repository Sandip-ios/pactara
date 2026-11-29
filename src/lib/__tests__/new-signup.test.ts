import { describe, expect, it } from 'vitest';
import { ageBand, canCreateAccount, nextSignupStep, previousSignupStep, showPasswordError, signupErrorKind, signupProgress, signupSteps, validSignupEmail } from '../new-signup';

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
