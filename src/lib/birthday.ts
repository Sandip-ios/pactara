export type BirthdayParts = { year: number; month: number; day: number };
export const birthdayMonths = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}
export function birthdayBounds(today: Date, minAge = 13) {
  const year = today.getFullYear() - minAge;
  const month = today.getMonth() + 1;
  return { minYear: today.getFullYear() - 100, max: { year, month, day: Math.min(today.getDate(), daysInMonth(year, month)) } };
}
export function clampBirthday(value: BirthdayParts, today: Date, minAge = 13): BirthdayParts {
  const { minYear, max } = birthdayBounds(today, minAge);
  const year = Math.max(minYear, Math.min(max.year, value.year));
  const month = Math.max(1, Math.min(year === max.year ? max.month : 12, value.month));
  const day = Math.max(1, Math.min(daysInMonth(year, month), year === max.year && month === max.month ? max.day : 31, value.day));
  return { year, month, day };
}
export function initialBirthday(today: Date): BirthdayParts {
  return { year: today.getFullYear() - 25, month: 1, day: 1 };
}
export function birthdayISO(value: BirthdayParts) {
  return `${value.year}-${String(value.month).padStart(2, '0')}-${String(value.day).padStart(2, '0')}`;
}
export function birthdayAge(value: BirthdayParts, today: Date) {
  return today.getFullYear() - value.year - (today.getMonth() + 1 < value.month || (today.getMonth() + 1 === value.month && today.getDate() < value.day) ? 1 : 0);
}
export function birthdayCanContinue(moved: boolean, busy: boolean) { return moved && !busy; }
export async function saveBirthdayAndContinue(moved: boolean, save: () => PromiseLike<{ error: unknown }>, next: () => Promise<void>) {
  if (!moved) return;
  const { error } = await save();
  if (error) throw new Error('Could not save your birthday. Please try again.');
  await next();
}