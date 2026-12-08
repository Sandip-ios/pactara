/** "Pick an end date" rules. Dates are local ISO days (YYYY-MM-DD); the picked date is the pact's last day. */
import { addDays } from "./pact-cycle";

const DAY = 86_400_000;
const dayNum = (iso: string) => Date.parse(`${iso}T00:00:00Z`) / DAY;
export const MAX_PACT_DAYS = 365;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDay = (v: unknown): v is string => typeof v === "string" && ISO.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;

/** Pact length from `start` through `end`, counting the start as day 1. */
export const pactDaysThrough = (start: string, end: string) => Math.round(dayNum(end) - dayNum(start)) + 1;

/** Server: duration for an end date, or null when it is before the start. Clamped to 1..365. */
export function durationForEndDate(start: string, end: string): number | null {
  if (end < start) return null;
  return Math.min(MAX_PACT_DAYS, Math.max(1, pactDaysThrough(start, end)));
}

/** Earliest and latest pickable end dates: tomorrow through today + 364 (a pact is never over 365 days). */
export const endDateBounds = (today: string) => ({ min: addDays(today, 1), max: addDays(today, MAX_PACT_DAYS - 1) });
export const isPickableEndDate = (today: string, iso: string) => { const b = endDateBounds(today); return iso >= b.min && iso <= b.max; };

/** End date shown for a saved length (signup resume). */
export const endDateForDays = (today: string, days: number) => addDays(today, Math.max(1, days) - 1);

/** "Mon, Feb 8, 2027" */
export const formatEndDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
export const pactLengthLabel = (days: number) => `${days}-day pact`;

/** The device's local date. */
export const deviceToday = (now: Date = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

export type CalendarCell = { iso: string; day: number; inMonth: boolean };
/** Sunday-first weeks covering a month (`month` 0-11), with neighbouring days filling the first and last week. */
export function monthWeeks(year: number, month: number): CalendarCell[][] {
  const first = new Date(Date.UTC(year, month, 1));
  const start = addDays(first.toISOString().slice(0, 10), -first.getUTCDay());
  const lastIso = new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);
  const weeks: CalendarCell[][] = [];
  let cur = start;
  while (cur <= lastIso) {
    const week: CalendarCell[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(`${cur}T00:00:00Z`);
      week.push({ iso: cur, day: d.getUTCDate(), inMonth: d.getUTCMonth() === month });
      cur = addDays(cur, 1);
    }
    weeks.push(week);
  }
  return weeks;
}
export const monthLabel = (year: number, month: number) => new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
