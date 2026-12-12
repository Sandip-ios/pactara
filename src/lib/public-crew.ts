/**
 * Public crews are Pactara-run, open to anyone, with no member cap, no pact and
 * no crew streak. Crew-wide pushes are muted there; direct interactions still notify.
 */
export type CrewPushKind = "check_in" | "crew_progress" | "nudge" | "crew_streak" | "pact" | "cheer" | "comment" | "reply" | "mention" | "chat" | "thought" | "workout";
const MUTED_IN_PUBLIC: ReadonlySet<CrewPushKind> = new Set([
  "check_in", "crew_progress", "nudge", "crew_streak", "pact", "chat", "thought", "workout",
]);

export function crewPushAllowed(kind: CrewPushKind, isPublic: boolean) {
  return !isPublic || !MUTED_IN_PUBLIC.has(kind);
}

/** The public crew's owner manages it, but is not a participant. */
export function crewParticipant(isPublic: boolean, ownerId: string | null | undefined, userId: string) {
  return !isPublic || userId !== ownerId;
}

/** Public Posts contains real check-ins and posts, never status-only entries. */
export function crewFeedEntryAllowed(isPublic: boolean, kind: string) {
  return !isPublic || kind === "checkins" || kind === "update";
}

export function crewCheckInCountLabel(isPublic: boolean, checkedIn: number, members: number) {
  return isPublic ? `${checkedIn} checked in today` : `${checkedIn} of ${members} checked in`;
}

/** Public crews never compute or show a crew streak. */
export function crewStreakFor(isPublic: boolean, compute: () => number) {
  return isPublic ? 0 : compute();
}

/** "{n} in today" for public crews; private crews keep "x of y in". */
export function dayInLabel(isPublic: boolean, checkedIn: number, members: number) {
  return isPublic ? `${checkedIn} in today` : `${checkedIn} of ${members} in`;
}

export function publicCrewMeta(memberCount: number) {
  return `Public · ${memberCount} ${memberCount === 1 ? "member" : "members"} · daily`;
}

export function joinInstantLine(memberCount: number) {
  return `${memberCount} ${memberCount === 1 ? "person is" : "people are"} getting ready here. Joining is instant, no approval needed.`;
}

/** Viewer's own line on a public crew's Today card. */
export function publicTodayLine(checkedIn: boolean, streak: number) {
  if (checkedIn) return streak > 0 ? `You're in today. Your ${streak}-day streak is safe.` : "You're in today. Nice work.";
  return streak > 0 ? `You're not in yet today. Check in to keep your ${streak}-day streak going.` : "You're not in yet today. Check in to start your streak.";
}

/** Newest first; the card shows up to 5 rows, the full list sits behind "See all". */
export function recentCheckIns<T extends { createdAt: string }>(rows: T[], max = 5): T[] {
  return [...rows].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, max);
}

/** Public crews have no personal goal or pact; private crews keep both rows. */
export function crewMenuRules(isPublic: boolean) {
  return {
    subtitle: isPublic ? "Public. Anyone can join." : "Private. Only members see inside.",
    showGoal: !isPublic,
    showPact: !isPublic,
  };
}

/** Activity kinds public crews never show: joins and every pact item. */
export function publicCrewActivityKindHidden(kind: string, isPublic: boolean) {
  return isPublic && (kind === "join" || kind === "pact_signed" || kind === "pact_complete");
}
