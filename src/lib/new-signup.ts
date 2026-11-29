// New signup (Phase 7, part 1A): pure step, age and validation rules.
import { birthdayAge, type BirthdayParts } from './birthday';

export type NewSignupStep = 'welcome' | 'name' | 'username' | 'birthday' | 'too-young' | 'privacy' | 'teen' | 'account' | 'photo';
export type AgeBand = 'under13' | 'teen' | 'adult';
export const NEW_SIGNUP_FLAG = 'new_signup_enabled';
export const NEW_SIGNUP_RESUME_STEP = 'new-photo';

export function ageBand(value: BirthdayParts, today: Date): AgeBand {
  const age = birthdayAge(value, today);
  return age < 13 ? 'under13' : age < 18 ? 'teen' : 'adult';
}
/** The progress-bar steps for this person's path (Welcome and Too young are not counted). */
export function signupSteps(band: AgeBand | null): NewSignupStep[] {
  return ['name', 'username', 'birthday', band === 'teen' ? 'teen' : 'privacy', 'account', 'photo'];
}
export function signupProgress(step: NewSignupStep, band: AgeBand | null) {
  const steps = signupSteps(band);
  const index = steps.indexOf(step);
  return { index: index + 1, total: steps.length };
}
export function nextSignupStep(step: NewSignupStep, band: AgeBand | null): NewSignupStep {
  if (step === 'welcome') return 'name';
  if (step === 'birthday') return band === 'under13' ? 'too-young' : band === 'teen' ? 'teen' : 'privacy';
  const steps = signupSteps(band);
  return steps[steps.indexOf(step) + 1] ?? 'photo';
}
export function previousSignupStep(step: NewSignupStep, band: AgeBand | null): NewSignupStep {
  if (step === 'name') return 'welcome';
  if (step === 'too-young') return 'birthday';
  const steps = signupSteps(band);
  return steps[steps.indexOf(step) - 1] ?? 'welcome';
}
export const validSignupEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
export const validSignupPassword = (password: string) => password.length >= 8;
/** The short-password error shows only after leaving the field or trying to continue. */
export function showPasswordError(password: string, touched: boolean) {
  return touched && password.length > 0 && !validSignupPassword(password);
}
export function canCreateAccount(email: string, password: string, usedEmail: string | null, busy: boolean) {
  return !busy && validSignupEmail(email) && validSignupPassword(password) && (usedEmail === null || email.trim().toLowerCase() !== usedEmail);
}
export type SignupErrorKind = 'email-used' | 'offline' | 'other';
export function signupErrorKind(error: unknown, online = true): SignupErrorKind {
  if (!online) return 'offline';
  const e = error as { code?: string; message?: string; name?: string; status?: number } | null;
  const message = (e?.message ?? '').toLowerCase();
  if (e?.code === 'user_already_exists' || e?.code === 'email_exists' || message.includes('already registered') || message.includes('already been registered')) return 'email-used';
  if (e?.name === 'AuthRetryableFetchError' || message.includes('failed to fetch') || message.includes('network') || message.includes('load failed') || e?.status === 0) return 'offline';
  return 'other';
}
