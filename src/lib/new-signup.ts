// New signup (Phase 7, part 1A): pure step, age and validation rules.
import { birthdayAge, type BirthdayParts } from './birthday';

export type NewSignupStep = 'welcome' | 'name' | 'username' | 'birthday' | 'too-young' | 'privacy' | 'teen' | 'account' | 'photo' | 'plan'
  | 'method' | 'crew-name' | 'pact' | 'members' | 'invite' | 'notify';
/** Everyone plans their workouts and meals after Photo. 'invited' ends there (the invite's crew is joined); 'crew' continues to Method and Start a crew. */
export type SignupPath = 'invited' | 'crew';
export const CREW_STEPS: NewSignupStep[] = ['method', 'crew-name', 'pact', 'members', 'invite', 'notify'];
export type AgeBand = 'under13' | 'teen' | 'adult';
export const NEW_SIGNUP_FLAG = 'new_signup_enabled';

export function ageBand(value: BirthdayParts, today: Date): AgeBand {
  const age = birthdayAge(value, today);
  return age < 13 ? 'under13' : age < 18 ? 'teen' : 'adult';
}
/** The progress-bar steps for this person's path (Welcome and Too young are not counted). */
export function signupSteps(band: AgeBand | null, path: SignupPath = 'invited'): NewSignupStep[] {
  const base: NewSignupStep[] = ['name', 'username', 'birthday', band === 'teen' ? 'teen' : 'privacy', 'account', 'photo', 'plan'];
  return path === 'crew' ? [...base, ...CREW_STEPS] : base;
}
export function signupProgress(step: NewSignupStep, band: AgeBand | null, path: SignupPath = 'invited') {
  const steps = signupSteps(band, path);
  const index = steps.indexOf(step);
  return { index: index + 1, total: steps.length };
}
/** The one signup bar: steps before Photo spread evenly below it, the plan questions fill 38 to 88 (see plan-setup-flow), the crew steps finish it. */
export const SIGNUP_PERCENT = { photo: 32, plan: 38, planEnd: 88, method: 94 } as const;
export function signupProgressPercent(step: NewSignupStep, band: AgeBand | null, path: SignupPath = 'invited'): number {
  if (step === 'photo') return SIGNUP_PERCENT.photo;
  if (step === 'plan') return SIGNUP_PERCENT.plan;
  const steps = signupSteps(band, path);
  const before = steps.slice(0, steps.indexOf('photo'));
  const i = before.indexOf(step);
  if (i >= 0) return (SIGNUP_PERCENT.photo * (i + 1)) / (before.length + 1);
  const c = CREW_STEPS.indexOf(step);
  if (c < 0) return 0;
  return SIGNUP_PERCENT.method + ((100 - SIGNUP_PERCENT.method) * c) / (CREW_STEPS.length - 1);
}
export function nextSignupStep(step: NewSignupStep, band: AgeBand | null, path: SignupPath = 'invited'): NewSignupStep {
  if (step === 'welcome') return 'name';
  if (step === 'birthday') return band === 'under13' ? 'too-young' : band === 'teen' ? 'teen' : 'privacy';
  const steps = signupSteps(band, path);
  return steps[steps.indexOf(step) + 1] ?? step;
}
export function previousSignupStep(step: NewSignupStep, band: AgeBand | null, path: SignupPath = 'invited'): NewSignupStep {
  if (step === 'name') return 'welcome';
  if (step === 'too-young') return 'birthday';
  const steps = signupSteps(band, path);
  return steps[steps.indexOf(step) - 1] ?? 'welcome';
}
/** Steps after the account exists that a reopened app can resume on (Photo has no back step). */
export const RESUMABLE_STEPS: NewSignupStep[] = ['photo', 'plan', ...CREW_STEPS];
/** True for a resume saved by the new signup (any step after the account exists). */
export const isNewSignupResume = (key: string | undefined) => resumeSignupStep(key, true) !== null;
export const resumeStepKey = (step: NewSignupStep) => `new-${step}`;
/** Maps a saved resume key to a step; crew steps after Name need the created crew, otherwise Method. */
export function resumeSignupStep(key: string | undefined, hasCrew: boolean): NewSignupStep | null {
  if (!key?.startsWith('new-')) return null;
  const step = key.slice(4) as NewSignupStep;
  if (!RESUMABLE_STEPS.includes(step)) return null;
  if (['members', 'invite', 'notify'].includes(step) && !hasCrew) return 'method';
  return step;
}
export type PactChoice = 30 | 60 | 90 | 'custom';
/** Pact length in days, or null while a custom value is not a whole number from 1 to 365. */
export function pactDays(choice: PactChoice, custom: string): number | null {
  if (choice !== 'custom') return choice;
  if (!/^\d{1,3}$/.test(custom.trim())) return null;
  const n = Number(custom.trim());
  return n >= 1 && n <= 365 ? n : null;
}
/** "Build your crew": how many people must be invited before Continue unlocks. */
export const MIN_INVITED_FRIENDS = 1;
export const canContinueInviteStep = (count: number) => count >= MIN_INVITED_FRIENDS;
/** "Build your crew" subtitle shown under the heading. */
export const inviteStepSubtitle = (count: number, max: number) =>
  `${count} of ${max} added. Add at least one friend to keep you on track.`;
export const inviteContinueLabel = (count: number) => (count > 0 ? `Continue (${count} invited)` : 'Continue');
/** First name of the first person invited, for the sample notification; Kemi when nobody was invited. */
export function sampleCheckInName(invitedNames: string[]) {
  const first = invitedNames.map(n => n.trim().split(/\s+/)[0] ?? '').find(Boolean);
  return first || 'Kemi';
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

/* ---------------- an account made on the public quiz, first time in the app ---------------- */

/** The screens it still needs, before the shared crew steps. Under 18 the account stays private, so there is nothing to pick. */
export const quizSetupSteps = (adult: boolean): NewSignupStep[] => ['username', ...(adult ? ['privacy' as const] : []), 'photo', ...CREW_STEPS];
export function quizSetupProgress(step: NewSignupStep, adult: boolean) {
  const steps = quizSetupSteps(adult);
  const index = steps.indexOf(step) + 1;
  const before = steps.indexOf('method');
  // The crew steps keep the place they have in the normal sign-up.
  const percent = CREW_STEPS.includes(step) ? signupProgressPercent(step, null, 'crew') : (SIGNUP_PERCENT.method * index) / (before + 1);
  return { index, total: steps.length, percent };
}
/** Where they are: what the account already has decides first, then the step this phone remembers. */
export function quizSetupStep(done: { adult: boolean; username: string | null; privacyChosen: boolean }, saved: string | undefined): NewSignupStep {
  if (!done.username) return 'username';
  if (done.adult && !done.privacyChosen) return 'privacy';
  const step = saved?.startsWith('new-') ? (saved.slice(4) as NewSignupStep) : null;
  return step && step !== 'plan' && RESUMABLE_STEPS.includes(step) ? step : 'photo';
}
