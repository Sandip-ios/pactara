/**
 * Pure streak / rest-day rules shared by the hourly job, the profile screens,
 * the Groups tab and Home. Everything here works on local calendar dates
 * ("YYYY-MM-DD") in the member's own timezone.
 *
 * - A week runs Monday → Sunday in the member's timezone.
 * - Rest days per week per group = 7 − days_per_week, except daily groups
 *   (frequency "daily" or 7 days a week), which keep 2 rest days a week.
 * - When a day closes with no check-in, a rest day is used automatically if
 *   one is left this week; otherwise the day is missed.
 * - Weekly target = 7 − rest days (daily groups: 5).
 * - Extra workouts beyond the weekly target never bank rest days.
 */

export const DAILY_GROUP_REST_DAYS = 2;

/** Local calendar date for an instant in an IANA timezone. */
export function localDateIn(timezone: string, when: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(when);
  } catch {
    return when.toISOString().slice(0, 10);
  }
}

export function addDaysIso(iso: string, delta: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

/** Monday of the week containing this local date. */
export function weekStartIso(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
  const sinceMonday = (dow + 6) % 7;
  return addDaysIso(iso, -sinceMonday);
}

/** Sunday of the week containing this local date. */
export function weekEndIso(iso: string): string {
  return addDaysIso(weekStartIso(iso), 6);
}

/** Today's date and its Mon–Sun week in the member's timezone. */
export function localWeek(timezone: string, now: Date = new Date()) {
  const today = localDateIn(timezone, now);
  return { today, weekStart: weekStartIso(today), weekEnd: weekEndIso(today) };
}

export type GroupSchedule = { frequency?: string | null; days_per_week?: number | null };

function isDailyGroup(g: GroupSchedule): boolean {
  const dpw = g.days_per_week ?? 7;
  return (g.frequency ?? "daily") === "daily" || dpw >= 7;
}

function scheduledDays(g: GroupSchedule): number {
  return Math.max(1, Math.min(7, g.days_per_week ?? 7));
}

/** Rest days a member gets per Mon–Sun week in this group. */
export function restAllowance(g: GroupSchedule): number {
  if (isDailyGroup(g)) return DAILY_GROUP_REST_DAYS;
  return 7 - scheduledDays(g);
}

/**
 * Workouts a member owes this group per week = the days left after rest days,
 * so the target and the rest allowance always add up to 7 (daily groups: 5).
 */
export function weeklyTarget(g: GroupSchedule): number {
  return 7 - restAllowance(g);
}

/** A crew's rule as members read it: "5 check-ins a week", "1 check-in a week", or "Every day" when no rest days are left. */
export function crewRuleLabel(g: GroupSchedule): string {
  const t = weeklyTarget(g);
  if (t >= 7) return "Every day";
  return `${t} ${t === 1 ? "check-in" : "check-ins"} a week`;
}

export type ClosedDayOutcome = "kept" | "rest" | "missed";

/**
 * What happens when a member's day closes for one group.
 * `protectedDay` = a rest or streak-freeze row already covers the day.
 */
export function closeDay(input: {
  checkedIn: boolean;
  protectedDay: boolean;
  restUsedThisWeek: number;
  allowance: number;
}): ClosedDayOutcome {
  if (input.checkedIn || input.protectedDay) return "kept";
  if (input.restUsedThisWeek < input.allowance) return "rest";
  return "missed";
}

/**
 * Streak rule shared by every screen and job: rest days and streak freezes
 * keep an existing streak alive, but never start one or make one up alone.
 * A run of consecutive kept days counts only when it holds at least one real
 * check-in; it then counts every day in the run, rest and freeze days included.
 *
 * `checkIns` = real check-in days. `covered` = days that only keep a run alive
 * (rest rows, freeze rows, carried-over personal rest days); it may repeat
 * check-in days. Always pass them separately, never one merged set.
 */
export function currentStreak(checkIns: ReadonlySet<string>, covered: Iterable<string>, today: string): number {
  const kept = new Set<string>(checkIns);
  for (const d of covered) kept.add(d);
  let cursor = kept.has(today) ? today : addDaysIso(today, -1);
  let streak = 0;
  let real = false;
  while (kept.has(cursor)) {
    streak += 1;
    if (checkIns.has(cursor)) real = true;
    cursor = addDaysIso(cursor, -1);
  }
  return real ? streak : 0;
}

/** Longest run that holds a real check-in (same rule as `currentStreak`), with its first and last day. */
export function bestStreakRun(
  checkIns: Iterable<string>,
  covered: Iterable<string>,
): { count: number; start: string | null; end: string | null } {
  const real = new Set(checkIns);
  const sorted = [...new Set([...real, ...covered])].sort();
  let best: { count: number; start: string | null; end: string | null } = { count: 0, start: null, end: null };
  let start: string | null = null;
  let prev: string | null = null;
  let run = 0;
  let hasReal = false;
  for (const s of sorted) {
    if (prev && addDaysIso(prev, 1) === s) run += 1;
    else {
      start = s;
      run = 1;
      hasReal = false;
    }
    if (real.has(s)) hasReal = true;
    if (hasReal && run > best.count) best = { count: run, start, end: s };
    prev = s;
  }
  return best;
}

export function bestStreak(checkIns: Iterable<string>, covered: Iterable<string>): number {
  return bestStreakRun(checkIns, covered).count;
}

/** Last `n` local days ending today, oldest first, with kept flags. */
export function pastDays(kept: Set<string>, today: string, n: number) {
  const out: { date: string; checked: boolean }[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const date = addDaysIso(today, -i);
    out.push({ date, checked: kept.has(date) });
  }
  return out;
}

/** Distinct check-in days in this Mon–Sun week and the one before. */
export function weekCounts(checkInDates: Iterable<string>, today: string) {
  const thisStart = weekStartIso(today);
  const lastStart = addDaysIso(thisStart, -7);
  let thisWeek = 0;
  let lastWeek = 0;
  for (const d of new Set(checkInDates)) {
    if (d >= thisStart && d <= today) thisWeek += 1;
    else if (d >= lastStart && d < thisStart) lastWeek += 1;
  }
  return { thisWeek, lastWeek };
}

/**
 * Group streak: consecutive days where every member who had joined by that
 * day either checked in or had a rest/freeze row. Each member's `kept` set
 * (check-ins plus rest/freeze days), `checkIns` and `joinedOn` are in that
 * member's own timezone. Like a member's streak, the run counts only when
 * someone really checked in during it.
 */
export function groupStreak(
  members: { joinedOn: string; kept: ReadonlySet<string>; checkIns: ReadonlySet<string> }[],
  today: string,
  maxDays = 365,
): number {
  const everyone = (iso: string) => {
    const required = members.filter((m) => m.joinedOn <= iso);
    return required.length > 0 && required.every((m) => m.kept.has(iso));
  };
  let cursor = everyone(today) ? today : addDaysIso(today, -1);
  let streak = 0;
  let real = false;
  while (streak < maxDays && everyone(cursor)) {
    streak += 1;
    if (!real && members.some((m) => m.joinedOn <= cursor && m.checkIns.has(cursor))) real = true;
    cursor = addDaysIso(cursor, -1);
  }
  return real ? streak : 0;
}

/**
 * True when today would really be missed for this group: no check-in, no
 * rest/freeze row covering today, and no rest days left this week.
 */
export function dayAtRisk(input: {
  checkedInToday: boolean;
  protectedToday: boolean;
  restUsedThisWeek: number;
  allowance: number;
}): boolean {
  return (
    closeDay({
      checkedIn: input.checkedInToday,
      protectedDay: input.protectedToday,
      restUsedThisWeek: input.restUsedThisWeek,
      allowance: input.allowance,
    }) === "missed"
  );
}

/**
 * "Weeks on goal": completed Mon–Sun weeks since joining where distinct
 * check-in days reached the weekly target. Rest and freeze days don't count
 * toward the target. A week only counts once it has fully ended, and the
 * joining week counts only when the member joined on its Monday.
 */
export function weeksOnGoal(
  checkInDates: Iterable<string>,
  joinedOn: string,
  today: string,
  target: number,
): { hit: number; completed: number } {
  const days = new Set(checkInDates);
  const currentWeekStart = weekStartIso(today);
  let start = weekStartIso(joinedOn);
  if (start < joinedOn) start = addDaysIso(start, 7);
  let hit = 0;
  let completed = 0;
  for (let ws = start; ws < currentWeekStart; ws = addDaysIso(ws, 7)) {
    completed += 1;
    let n = 0;
    for (let i = 0; i < 7; i++) if (days.has(addDaysIso(ws, i))) n += 1;
    if (n >= target) hit += 1;
  }
  return { hit, completed };
}

export type WeekDayState = "checked" | "rest" | "none";

/** Monday → Sunday states for the week starting `weekStart`. */
export function weekDayStates(
  weekStart: string,
  checkIns: Set<string>,
  restOrFreeze: Set<string>,
): { date: string; state: WeekDayState }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysIso(weekStart, i);
    const state: WeekDayState = checkIns.has(date) ? "checked" : restOrFreeze.has(date) ? "rest" : "none";
    return { date, state };
  });
}

/**
 * Rest days left this week for the group being checked in to. Falls back to
 * the fewest left across groups only when that group isn't known.
 */
export function restLeftForGroup(
  groups: { groupId: string; restLeft: number }[],
  groupId: string | null | undefined,
): number {
  const match = groupId ? groups.find((g) => g.groupId === groupId) : undefined;
  if (match) return match.restLeft;
  return groups.length ? Math.min(...groups.map((g) => g.restLeft)) : 0;
}

/** A day is covered for a group when it has a check-in, rest row or freeze row. */
export function dayCovered(date: string, checkIns: Set<string>, restOrFreeze: Set<string>): boolean {
  return checkIns.has(date) || restOrFreeze.has(date);
}

const WEEKDAY_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type DayLabel = {
  kind: "today" | "yesterday" | "weekday" | "dated";
  label: string;
};

/** The member's own local day, named the shortest useful way. */
function dayLabelParts(localDate: string, memberToday: string): DayLabel {
  const [y, m, d] = localDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (localDate === memberToday) return { kind: "today", label: "Today" };
  if (addDaysIso(memberToday, -1) === localDate) return { kind: "yesterday", label: "Yesterday" };
  if (localDate >= addDaysIso(memberToday, -6) && localDate < memberToday) {
    return { kind: "weekday", label: WEEKDAY_LONG[dt.getUTCDay()] };
  }
  return { kind: "dated", label: `${MONTH_SHORT[dt.getUTCMonth()]} ${dt.getUTCDate()}` };
}

/**
 * Day label next to a missed or rested card, from the member's own local dates:
 * "Today", "Yesterday", "Tuesday" within the past week, else "Nov 3".
 */
export function missedDayLabel(localDate: string, memberToday: string): string {
  return dayLabelParts(localDate, memberToday).label;
}

/**
 * The missed-card sentence: "Your group missed you yesterday." /
 * "Your group missed you Tuesday." / "Your group missed you on Nov 3."
 */
export function missedDaySentence(localDate: string, memberToday: string): string {
  const { kind, label } = dayLabelParts(localDate, memberToday);
  if (kind === "today") return "Your group missed you today.";
  if (kind === "yesterday") return "Your group missed you yesterday.";
  if (kind === "weekday") return `Your group missed you ${label}.`;
  return `Your group missed you on ${label}.`;
}
