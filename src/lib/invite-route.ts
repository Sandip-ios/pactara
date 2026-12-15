/**
 * Where an opened invite link (/join/<crew>) sends a signed-in member.
 * Pure, so the classic/new split stays testable. Classic keeps its own
 * screens; the new version never lands on a classic crew or join page.
 */
import type { AppVersion } from "./app-version";
import type { InviteResolution } from "./invite-resolver";

export type InviteDestination =
  /** Classic behaviour, untouched: classic crew page for members, classic join page otherwise. */
  | "classic"
  /** New crew page, /crews/<id>. */
  | "crew"
  /** New not-joined view, /crews/<id>/preview (Join crew / Ask to join). */
  | "preview"
  /** Invite to a private crew nobody can find: the invite itself is the way in. */
  | "invite-join"
  /** Still finding out whether the private crew can be found. */
  | "wait"
  /** Signed out, mobile browser, or a dead/full invite: the invite page handles it as before. */
  | "stay";

export type InviteDestinationInput = {
  version: AppVersion;
  resolution: InviteResolution;
  isSignedIn: boolean;
  /** Phone browser outside the app: keeps the App Store handoff page. */
  isMobileWeb: boolean;
  isPublic: boolean;
  /** Does the new not-joined view show this crew to this person? null = not known yet. */
  findable: boolean | null;
};

export function inviteDestination(input: InviteDestinationInput): InviteDestination {
  const { version, resolution, isSignedIn, isMobileWeb, isPublic, findable } = input;
  if (!isSignedIn) return "stay";
  if (version !== "new") return "classic";
  if (resolution === "ALREADY_MEMBER") return "crew";
  if (isMobileWeb) return "stay";
  if (resolution !== "JOIN_REQUIRED" && resolution !== "GROUP_FULL") return "stay";
  if (isPublic) return "preview";
  if (findable === null) return "wait";
  if (findable) return "preview";
  // Hidden private crew: only the invite can let them in, unless it is full.
  return resolution === "JOIN_REQUIRED" ? "invite-join" : "stay";
}

export type AfterInviteJoin = "crew" | "classic-crew" | "goal";

/** Where a successful join from the invite page goes next. */
export function afterInviteJoin(input: {
  version: AppVersion;
  alreadyMember: boolean;
  isPublic: boolean;
}): AfterInviteJoin {
  const inCrewNow = input.alreadyMember || input.isPublic;
  if (input.version !== "new") return inCrewNow ? "classic-crew" : "goal";
  // Private crews still need the personal goal and the pact first; the pact
  // step then opens the new crew page (see invite-joined marker below).
  return inCrewNow ? "crew" : "goal";
}

const JOINED_KEY = "pactara-invite-joined-crew";

/** Remember a private crew just joined by invite, so the pact step can open its new crew page. */
export function markInviteJoined(groupId: string) {
  try { sessionStorage.setItem(JOINED_KEY, groupId); } catch { /* ignore */ }
}

/** True once, for the crew that was just joined by invite. */
export function consumeInviteJoined(groupId: string): boolean {
  try {
    if (sessionStorage.getItem(JOINED_KEY) !== groupId) return false;
    sessionStorage.removeItem(JOINED_KEY);
    return true;
  } catch {
    return false;
  }
}
