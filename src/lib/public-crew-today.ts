import { localDateIn } from "./streak-rules";

/**
 * Public crews (groups.is_public): Home shows only who checked in today and the
 * celebration card shows a count, never other members' faces or weekly tallies.
 */

/** Other members shown on Home's "Checked in today" before the "+N more" circle. */
export const PUBLIC_SHOWN_OTHERS = 3;

/** Upper bound of today's rows read for a public crew, so huge crews stay fast. */
export const PUBLIC_TODAY_ROW_LIMIT = 1000;

/** Celebration line under the crew name: "{n} checked in today", n includes you. */
export function publicCelebrationLine(n: number): string {
  return `${Math.max(0, n)} checked in today`;
}

/** "+N more" count: everyone else who checked in today minus the ones shown. */
export function publicMoreCount(othersCheckedIn: number, shown = PUBLIC_SHOWN_OTHERS): number {
  return Math.max(0, othersCheckedIn - Math.min(shown, othersCheckedIn));
}

/** What the Crew today card renders for a crew. Public crews never show nudges or tallies. */
export function crewTodayParts(isPublic: boolean) {
  return {
    title: isPublic ? "Checked in today" : "Crew today",
    showTally: !isPublic,
    showWeekDots: !isPublic,
    showLegend: !isPublic,
    showNudges: !isPublic,
  };
}

export type TodayRow = { user_id: string; activity: string | null; created_at: string | null };
export type DatedTodayRow = TodayRow & { checkin_date: string };

/**
 * Keep only rows dated each member's OWN local today (same rule as private crews:
 * a member ahead of you may already be on your tomorrow). Members with no known
 * timezone fall back to the viewer's; you always use your own timezone.
 */
export function ownTodayRows<R extends DatedTodayRow>(
  rows: R[],
  tzByUser: Map<string, string | null | undefined>,
  viewerId: string,
  viewerTz: string,
  now: Date = new Date(),
): R[] {
  const todayFor = new Map<string, string>();
  return rows.filter((r) => {
    let d = todayFor.get(r.user_id);
    if (!d) {
      const tz = r.user_id === viewerId ? viewerTz : tzByUser.get(r.user_id) || viewerTz;
      d = localDateIn(tz, now);
      todayFor.set(r.user_id, d);
    }
    return r.checkin_date === d;
  });
}

/**
 * Today's check-ins for a public crew → distinct other members, newest first.
 * Excludes you and anyone blocked either way.
 */
export function publicTodayOthers(
  rows: TodayRow[],
  viewerId: string,
  blocked: Set<string>,
): { recent: { userId: string; activity: string | null }[]; total: number } {
  const sorted = [...rows].sort((a, b) => String(b.created_at ?? "").localeCompare(String(a.created_at ?? "")));
  const seen = new Map<string, string | null>();
  for (const r of sorted) {
    if (r.user_id === viewerId || blocked.has(r.user_id) || seen.has(r.user_id)) continue;
    seen.set(r.user_id, r.activity);
  }
  const all = [...seen.entries()];
  return {
    recent: all.slice(0, PUBLIC_SHOWN_OTHERS).map(([userId, activity]) => ({ userId, activity })),
    total: all.length,
  };
}
