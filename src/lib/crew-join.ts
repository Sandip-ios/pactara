import { z } from "zod";
import { crewHasRoom, crewMemberLimit } from "./invite-resolver";
export { crewHasRoom, crewMemberLimit };

export const REQUEST_DAYS = 14;
export const JOIN_GOAL_MAX = 120;
export type RequestStatus = "pending" | "approved" | "declined" | "cancelled" | "expired";
export const crewIdInput = z.object({ groupId: z.string().uuid() });
export const requestIdInput = z.object({ requestId: z.string().uuid() });
export const decisionInput = requestIdInput.extend({ decision: z.enum(["approved", "declined"]) });
export const joinGoalInput = crewIdInput.extend({ goal: z.string().trim().max(JOIN_GOAL_MAX).nullable() });
export function effectiveRequestStatus(status: RequestStatus, createdAt: string, now = Date.now()): RequestStatus {
  return status === "pending" && now - Date.parse(createdAt) >= REQUEST_DAYS * 86400000 ? "expired" : status;
}
export function requestCanApprove(count: number, ended: boolean, blocked: boolean, status: RequestStatus, isPublic = false) {
  return status === "pending" && !ended && !blocked && crewHasRoom(count, isPublic);
}
/** Public crews are always listed (when active) and come first; private crews keep the owner rule. */
export function listedInDiscovery<O>(crew: { isPublic: boolean; discoverable: boolean }, owner: O, shown: (discoverable: boolean, owner: O) => boolean) {
  return crew.isPublic || shown(crew.discoverable, owner);
}
export function publicFirst<T extends { isPublic: boolean }>(crews: T[]): T[] {
  return [...crews.filter(c => c.isPublic), ...crews.filter(c => !c.isPublic)];
}
export const FIND_CREW_LEAD_PUBLIC = "People here notice when you skip. Join a public crew right away, or ask to join a private one.";
export type DiscoveryMember = { firstName: string; avatarUrl: string | null; isOwner: boolean };
export type DiscoveryCrew = {
  lastDay?: string | null; coverUrl?: string | null; emoji?: string; createdAt?: string; recentCheckIns?: number;
  id: string; name: string; about: string | null; memberCount: number; limit: number | null; isPublic: boolean; checkInsThisWeek?: number; daysPerWeek: number;
  crewStreak: number; ownerFirstName: string; members: DiscoveryMember[]; requestId: string | null; requested: boolean; isMember: boolean;
};
export type CrewWeekFilter = "any" | "3" | "4" | "5" | "6+";
export function filterDiscovery(crews: DiscoveryCrew[], week: CrewWeekFilter, open: boolean) {
  return crews.filter(c => (!open || c.limit === null || c.memberCount < c.limit) && (week === "any" || (week === "6+" ? c.daysPerWeek >= 6 : c.daysPerWeek === Number(week))));
}
export function requestAge(createdAt: string, now = Date.now()) {
  const days = Math.max(0, Math.floor((now - Date.parse(createdAt)) / 86400000));
  return days ? `${days}d ago` : "today";
}