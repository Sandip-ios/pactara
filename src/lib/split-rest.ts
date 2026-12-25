/**
 * A rest day in a member's training split counts as a rest day in their crews:
 * decided at read time, never written. The nightly job gives that day one of
 * the crew's rest days anyway, so screens and reminders only show it early.
 */
import { isSplitRestDay } from "@/lib/training-split";

export type SplitDays = { days: readonly number[]; startsOn: string };

/** Rest rows this Mon–Sun week (kind = rest only; freezes don't use a rest day). */
export function restUsedInWeek(restDates: Iterable<string>, weekStart: string, weekEnd: string): number {
  let n = 0;
  for (const d of restDates) if (d >= weekStart && d <= weekEnd) n += 1;
  return n;
}

/**
 * True when the member's own today is covered by their split's rest day in
 * this crew: a split rest day, not checked in, nothing already covering it,
 * and the crew still has a rest day left this week. With none left the
 * Check in button and the reminders stay.
 */
export function splitRestCovers(input: {
  split: SplitDays | null | undefined;
  /** The member's own local date. */
  today: string;
  checkedIn: boolean;
  /** A rest or freeze row already covers today. */
  covered: boolean;
  allowance: number;
  restUsedThisWeek: number;
}): boolean {
  if (input.checkedIn || input.covered) return false;
  if (!isSplitRestDay(input.split, input.today)) return false;
  return input.allowance - input.restUsedThisWeek > 0;
}

/** Rest days still open this week once today's split rest day is counted. */
export function restLeftAfterToday(allowance: number, restUsedThisWeek: number, coveredBySplit: boolean): number {
  return Math.max(0, allowance - restUsedThisWeek - (coveredBySplit ? 1 : 0));
}
