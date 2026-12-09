/**
 * Pure date math and shaping for the founder TV dashboard endpoint
 * (/api/public/founder/users). Calendar days are America/Chicago.
 * Output holds counts and first names only: never emails, ids or full names.
 */
export const DASH_TZ = "America/Chicago";
const DAY_MS = 86_400_000;

export type StatsProfile = { id: string; name: string; avatar_url: string | null; created_at: string };
export type StatsCheckIn = { user_id: string; group_id: string | null; created_at: string };
export type StatsCrew = { id: string; kind: string; is_public: boolean; ended_at: string | null };
export type StatsMember = { group_id: string; user_id: string };

const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: DASH_TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Chicago calendar date (YYYY-MM-DD) of an instant. */
export function chicagoDate(at: string | Date): string {
  return fmt.format(typeof at === "string" ? new Date(at) : at);
}

/** Whole calendar days from `date` back to `today` (0 = today). */
export function dayOffset(today: string, date: string): number {
  return Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${date}T00:00:00Z`)) / DAY_MS);
}

export function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function firstName(name: string): string {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

/** Checked in at or after signup and within 24 hours of it. */
export function withinDay1(signupAt: string, checkInAt: string): boolean {
  const d = Date.parse(checkInAt) - Date.parse(signupAt);
  return d >= 0 && d <= DAY_MS;
}

/** Quiet: last check-in 3 to 27 days ago (inside 28 days, none in the last 3). */
export function isQuiet(offsetOfLast: number): boolean {
  return offsetOfLast >= 3 && offsetOfLast <= 27;
}

/** Week-1 cohort: signed up 8 to 14 Chicago days ago. */
export function inWeek1Cohort(signupOffset: number): boolean {
  return signupOffset >= 8 && signupOffset <= 14;
}

export type StatsInput = {
  now: Date;
  profiles: StatsProfile[];
  checkIns: StatsCheckIn[]; // at least the last 35 days
  crews: StatsCrew[];
  members: StatsMember[];
};

export function buildFounderUserStats(input: StatsInput) {
  const today = chicagoDate(input.now);
  const off = (at: string) => dayOffset(today, chicagoDate(at));
  const byId = new Map(input.profiles.map((p) => [p.id, p]));
  const cis = input.checkIns.filter((c) => byId.has(c.user_id)).sort((a, b) => b.created_at.localeCompare(a.created_at));

  const activeIn = (lo: number, hi: number) => {
    const s = new Set<string>();
    for (const c of cis) { const o = off(c.created_at); if (o >= lo && o <= hi) s.add(c.user_id); }
    return s;
  };
  const signupsIn = (lo: number, hi: number) =>
    input.profiles.filter((p) => { const o = off(p.created_at); return o >= lo && o <= hi; });

  const todayPeople: { userId: string; firstName: string; avatarPath: string | null; at: string }[] = [];
  const seen = new Set<string>();
  for (const c of cis) {
    if (off(c.created_at) !== 0 || seen.has(c.user_id)) continue;
    seen.add(c.user_id);
    const p = byId.get(c.user_id)!;
    todayPeople.push({ userId: c.user_id, firstName: firstName(p.name), avatarPath: p.avatar_url, at: c.created_at });
    if (todayPeople.length === 6) break;
  }

  const last = cis[0];
  const new28 = signupsIn(0, 27);
  const day1 = new28.filter((p) => cis.some((c) => c.user_id === p.id && withinDay1(p.created_at, c.created_at)));
  const active7 = activeIn(0, 6);
  const cohort = input.profiles.filter((p) => inWeek1Cohort(off(p.created_at)));

  const privateCrews = input.crews.filter((g) => !g.is_public && g.kind === "group" && !g.ended_at);
  const healthy = privateCrews.filter((g) => {
    const s = new Set(cis.filter((c) => c.group_id === g.id && off(c.created_at) <= 6 && off(c.created_at) >= 0).map((c) => c.user_id));
    return s.size >= 2;
  });
  const activeNonSolo = new Set(input.crews.filter((g) => g.kind !== "solo" && !g.ended_at).map((g) => g.id));
  const inCrew = new Set(input.members.filter((m) => activeNonSolo.has(m.group_id) && byId.has(m.user_id)).map((m) => m.user_id));

  const lastAt = new Map<string, string>();
  for (const c of cis) if (!lastAt.has(c.user_id)) lastAt.set(c.user_id, c.created_at);
  const quiet = [...lastAt.entries()]
    .filter(([, at]) => isQuiet(off(at)))
    .slice(0, 6)
    .map(([uid, at]) => ({ firstName: firstName(byId.get(uid)!.name), lastAt: at }));

  const daily = Array.from({ length: 28 }, (_, i) => {
    const o = 27 - i;
    return { date: shiftDate(today, -o), actives: activeIn(o, o).size, signups: signupsIn(o, o).length };
  });

  return {
    asOf: input.now.toISOString(),
    totalUsers: input.profiles.length,
    newThisWeek: signupsIn(0, 6).length,
    newPrevWeek: signupsIn(7, 13).length,
    activeToday: activeIn(0, 0).size,
    activeThisWeek: active7.size,
    activePrevWeek: activeIn(7, 13).size,
    todayPeople,
    lastCheckIn: last ? { firstName: firstName(byId.get(last.user_id)!.name), at: last.created_at } : null,
    activation: { newUsers28d: new28.length, checkedInDay1: day1.length },
    week1Retention: { cohort: cohort.length, retained: cohort.filter((p) => active7.has(p.id)).length },
    crews: { privateActive: privateCrews.length, privateHealthy: healthy.length },
    inCrew: inCrew.size,
    quiet,
    daily,
  };
}
