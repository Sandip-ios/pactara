import type { DiscoveryCrew } from "./crew-join";
import type { GroupToday, MemberToday } from "./group-today.functions";

/** Pure cache updates applied right after a public crew join succeeds, before the server refetch lands. */
export type GroupsTodayData = { groups: GroupToday[]; firstName: string };
export type FindCrewsData = { crews: DiscoveryCrew[] };

export function withoutCrew<T extends { crews: { id: string }[] }>(data: T | undefined, groupId: string): T | undefined {
  return data ? { ...data, crews: data.crews.filter((c) => c.id !== groupId) } : data;
}

const localIso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Enough of a GroupToday for the crew screen to treat the viewer as a member on first paint. */
export function joinedPublicGroup(crew: DiscoveryCrew, me: { userId: string; firstName: string; avatarUrl: string | null; avatarColor: string }, now = new Date()): GroupToday {
  const today = localIso(now);
  const you: MemberToday = {
    userId: me.userId, name: me.firstName, firstName: me.firstName, avatarUrl: me.avatarUrl, avatarColor: me.avatarColor,
    isYou: true, isAdmin: false, status: "not_committed", committedAt: null, commitmentText: null, streak: 0,
    workoutStartedAt: null, workoutSessionId: null, resting: false, coverKind: null,
  };
  const others: MemberToday[] = crew.members.map((m, i) => ({ ...you, userId: `${crew.id}-member-${i}`, name: m.firstName, firstName: m.firstName, avatarUrl: m.avatarUrl, avatarColor: "", isYou: false }));
  return {
    id: crew.id, name: crew.name, emoji: crew.emoji ?? "", goal: null, isAdmin: false, durationDays: 365,
    frequency: crew.daysPerWeek >= 7 ? "daily" : "weekly", daysPerWeek: crew.daysPerWeek, dayNumber: 1, daysLeft: 365,
    memberCount: crew.memberCount + 1, doneCount: 0, groupStreak: 0, isPublic: true, kind: "group",
    members: [you, ...others], pactPhase: "running", pactStart: today, pactLastDay: crew.lastDay ?? today,
    shownUp: 0, ownerFirstName: crew.ownerFirstName,
  };
}

export function withJoinedGroup(data: GroupsTodayData | undefined, group: GroupToday): GroupsTodayData {
  if (!data) return { groups: [group], firstName: group.members.find((m) => m.isYou)?.firstName ?? "" };
  if (data.groups.some((g) => g.id === group.id)) return data;
  return { ...data, groups: [...data.groups, group] };
}

/** The viewer as already shown in another crew, so the placeholder uses their real name and photo. */
export function viewerFrom(data: GroupsTodayData | undefined) {
  for (const g of data?.groups ?? []) { const m = g.members.find((x) => x.isYou); if (m) return m; }
  return null;
}

/** Header label while the cover query is still loading: never fall back to private wording for a public crew. */
export function pendingAccessLabel(isPublic: boolean) {
  return isPublic ? ({ label: "Public", icon: "globe" } as const) : null;
}
