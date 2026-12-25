/**
 * A rest day in a member's training split counts as a rest day in their crews:
 * decided at read time, never written. The nightly job gives that day one of
 * the crew's rest days anyway, so screens and reminders only show it early.
 */
import { localWeek, restAllowance, type GroupSchedule } from "@/lib/streak-rules";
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

/**
 * For the reminder jobs: on a split rest day, each crew that still has a rest
 * day left reads as resting today (today joins its rest days in memory), so
 * the morning, evening and streak-risk pushes all leave it alone. Crews with
 * no rest day left are returned unchanged, and so are their reminders.
 */
export function withSplitRestToday<T extends { schedule: GroupSchedule; checkIns: Set<string>; rests: Set<string>; freezes: Set<string> }>(
  groups: T[], split: SplitDays | null | undefined, timezone: string, now: Date = new Date(),
  /** This week's rest dates per crew, when the caller's own `rests` don't reach back to Monday. */
  weekRests?: ReadonlyMap<string, Iterable<string>>,
): T[] {
  if (!split) return groups;
  const { today, weekStart, weekEnd } = localWeek(timezone, now);
  return groups.map((g) => {
    const covers = splitRestCovers({
      split, today, checkedIn: g.checkIns.has(today), covered: g.rests.has(today) || g.freezes.has(today),
      allowance: restAllowance(g.schedule),
      restUsedThisWeek: restUsedInWeek(new Set([...g.rests, ...(weekRests?.get((g as { groupId?: string }).groupId ?? "") ?? [])]), weekStart, weekEnd),
    });
    return covers ? { ...g, rests: new Set([...g.rests, today]) } : g;
  });
}
