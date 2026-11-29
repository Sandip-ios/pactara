import { isUnder18 } from './redesign-profile';
export type FirstOpenStep = 'whats-new' | 'username' | 'birthday' | 'privacy';
export type FirstOpenScreen = FirstOpenStep | 'all-set';
export function nextFirstOpenScreen(step: FirstOpenStep, steps: FirstOpenStep[]): FirstOpenScreen {
  return step === 'privacy' ? 'all-set' : steps[steps.indexOf(step) + 1] ?? 'all-set';
}
export function firstOpenHome(navigate: (options: { to: '/home'; replace: true }) => unknown) {
  return navigate({ to: '/home', replace: true });
}
export function allSetIsPrivate(isPrivate: boolean, birthday: string | null, today = new Date()) {
  return isPrivate || isUnder18(birthday, today);
}
export function needsPrivacyChoice(birthday: string | null, privacyChosenAt: string | null, today = new Date()) {
  return birthday !== null && privacyChosenAt === null && !isUnder18(birthday, today);
}
export function firstOpenSteps(username: string | null, birthday: string | null, privacyChosenAt: string | null, today = new Date()): FirstOpenStep[] {
  return ['whats-new', ...(username === null ? ['username' as const] : []), ...(birthday === null ? ['birthday' as const] : []), ...(needsPrivacyChoice(birthday, privacyChosenAt, today) ? ['privacy' as const] : [])];
}
/** Retain visited steps for Back, but re-evaluate privacy after the birthday save. */
export function refreshFirstOpenSteps(steps: FirstOpenStep[], birthday: string | null, privacyChosenAt: string | null, today = new Date()): FirstOpenStep[] {
  return [...steps.filter(step => step !== 'privacy'), ...(needsPrivacyChoice(birthday, privacyChosenAt, today) ? ['privacy' as const] : [])];
}
export function unfinishedStep(seen: string | null, username: string | null, birthday: string | null, privacyChosenAt: string | null): FirstOpenStep | null {
  if (!seen) return 'whats-new';
  if (username === null) return 'username';
  if (birthday === null) return 'birthday';
  return needsPrivacyChoice(birthday, privacyChosenAt) ? 'privacy' : null;
}
export function stepProgress(step: FirstOpenStep, steps: FirstOpenStep[]) {
  return (steps.indexOf(step) + 1) / steps.length;
}
export const normalizeUsername = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9._]/g, '');
export const validUsername = (value: string) => /^[a-z0-9._]{3,30}$/.test(value);
export function usernameCandidates(name: string) {
  const parts = name.trim().split(/\s+/).map(normalizeUsername);
  const first = parts[0] || 'member';
  const base = normalizeUsername(name).slice(0, 30);
  return [...new Set([base, `${first.slice(0, 24)}.lifts`, `${first.slice(0, 24)}trains`, `${first.slice(0, 28)}.${parts[1]?.[0] || 'p'}`, ...Array.from({ length: 100 }, (_, i) => `${(base || 'member').slice(0, 27)}${i + 1}`)])].filter(validUsername);
}
export async function availableUsernames(name: string, check: (candidate: string) => Promise<boolean>) {
  const available: string[] = [];
  for (const candidate of usernameCandidates(name)) {
    if (await check(candidate)) available.push(candidate);
    if (available.length === 4) break;
  }
  if (!available[0]) throw new Error('Could not find an available username. Please try again.');
  return { prefill: available[0], suggestions: available.slice(1, 4) };
}
export async function savePickedUsername(save: () => PromiseLike<{ error: { code?: string; message: string } | null }>) {
  const { error } = await save();
  if (error?.code === '23505') return 'taken' as const;
  if (error) throw new Error('Could not save your username. Please try again.');
  return 'saved' as const;
}