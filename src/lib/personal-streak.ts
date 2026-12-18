/**
 * Personal ("Just me") streak for a member with no active crew.
 * Same rules as a daily crew: Mon–Sun local weeks, 2 automatic rest days a
 * week (restAllowance of a daily crew), only the day matters (first check-in
 * counts), local dates only. Pure: callers pass the member's solo check-in dates.
 */
import { addDaysIso, closeDay, currentStreak, localDateIn, restAllowance, weekStartIso } from "./streak-rules";
import { crewsStillCounting, pactPhase } from "./pact-cycle";

/** Same member-local pact rule as the composer, Home and widget. */
export function hasNoCountingCrew(crews: { ended_at: string | null; start_date: string | null; duration_days: number | null; created_at: string }[], timezone: string, now = new Date()): boolean {
  const today = localDateIn(timezone, now);
  return crewsStillCounting(crews.filter((g) => g.ended_at === null).map((g) => ({
    pactPhase: pactPhase(today, g.start_date ?? localDateIn(timezone, new Date(g.created_at)), g.duration_days ?? 30),
  }))).length === 0;
}

export const PERSONAL_SCHEDULE = { frequency: "daily", days_per_week: 7 } as const;

/** Days that keep the personal streak alive: check-in days plus automatic rest days, from the first check-in until yesterday. */
export function personalKeptDays(checkInDates: Iterable<string>, today: string): Set<string> {
  const checks = new Set([...checkInDates].filter((d) => d <= today));
  const kept = new Set(checks);
  const first = [...checks].sort()[0];
  if (!first) return kept;
  const allowance = restAllowance(PERSONAL_SCHEDULE);
  let restUsed = 0;
  let week = weekStartIso(first);
  for (let d = first; d < today; d = addDaysIso(d, 1)) {
    const w = weekStartIso(d);
    if (w !== week) { week = w; restUsed = 0; }
    const outcome = closeDay({ checkedIn: checks.has(d), protectedDay: false, restUsedThisWeek: restUsed, allowance });
    if (outcome === "rest") { restUsed += 1; kept.add(d); }
  }
  return kept;
}

export function personalStreak(checkInDates: Iterable<string>, today: string): number {
  const checks = new Set(checkInDates);
  return currentStreak(checks, personalKeptDays(checks, today), today);
}

/** Mon–Sun row on the solo celebration, with the member's today flagged. */
export function soloWeekRow(today: string): { date: string; label: string; today: boolean }[] {
  const start = weekStartIso(today);
  return ["M", "T", "W", "T", "F", "S", "S"].map((label, i) => {
    const date = addDaysIso(start, i);
    return { date, label, today: date === today };
  });
}

/** Crew streak with the personal streak carried over: solo kept days join the crew's kept days. */
export function withCarriedOver(crewKept: Set<string>, soloCheckIns: Iterable<string>, today: string): Set<string> {
  const solo = [...soloCheckIns];
  if (!solo.length) return crewKept;
  return new Set([...crewKept, ...personalKeptDays(solo, today)]);
}
