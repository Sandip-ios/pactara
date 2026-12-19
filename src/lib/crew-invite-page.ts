// Rules for the web crew invite page (/join/<crew>): what a visitor who is not
// signed in may see, and the wording that depends on how the crew is joined.
import { crewParticipant } from "./public-crew";
import { isUnder18 } from "./discover-workouts";

export type InviteMode = "public" | "ask" | "invite";

/** From the crew's access label: Public, Ask to join, or Invite only. */
export function inviteMode(accessLabel: string): InviteMode {
  return accessLabel === "Public" ? "public" : accessLabel === "Ask to join" ? "ask" : "invite";
}

const DAY_MS = 86_400_000;
const dayNumber = (date: string) => Date.parse(`${date.slice(0, 10)}T00:00:00Z`) / DAY_MS;

/**
 * Whole days from `today` (yyyy-mm-dd) to the crew's end date, start_date +
 * duration_days. Null when the crew has no end date or it is today or past.
 */
export function daysToGo(startDate: string | null | undefined, durationDays: number | null | undefined, today: string): number | null {
  if (!startDate || !durationDays || durationDays < 1) return null;
  const start = dayNumber(startDate);
  const now = dayNumber(today);
  if (!Number.isFinite(start) || !Number.isFinite(now)) return null;
  const left = Math.round(start + durationDays - now);
  return left > 0 ? left : null;
}

export function daysToGoLabel(days: number) {
  return days === 1 ? "1 day to go" : `${days} days to go`;
}

/** Members shown as the crew's size: a public crew's Pactara owner never counts. */
export function inviteParticipants(isPublic: boolean, ownerId: string | null | undefined, memberIds: string[]): string[] {
  return [...new Set(memberIds)].filter((id) => crewParticipant(isPublic, ownerId, id));
}

export type InviteAuthor = { is_private: boolean | null; birthday: string | null };

/** Shown on the open web only for adults who chose a public profile. */
export function publicOnInvitePage(author: InviteAuthor | null | undefined, today: Date): boolean {
  return !!author && author.is_private === false && !!author.birthday && !isUnder18(author.birthday, today);
}

export type InviteClipRow = { id: string; userId: string; path: string | null; createdAt: string };
export type InviteClipRules = {
  isPublic: boolean;
  ownerId: string | null;
  /** Current members of the crew. */
  memberIds: ReadonlySet<string>;
  authors: ReadonlyMap<string, InviteAuthor>;
  /** Check-ins anyone hid or reported (unless the report was dismissed). */
  hiddenIds: ReadonlySet<string>;
  today: Date;
};

export const INVITE_CLIP_COUNT = 3;

/**
 * The newest check-ins with a video or photo that may appear on the invite
 * page. Only public crews show any; never the Pactara owner account, a
 * private or under-18 account, someone who left, or a hidden check-in.
 */
export function inviteClips<T extends InviteClipRow>(rows: T[], rules: InviteClipRules, max = INVITE_CLIP_COUNT): T[] {
  if (!rules.isPublic) return [];
  return rows
    .filter((r) => !!r.path && r.userId !== rules.ownerId && rules.memberIds.has(r.userId))
    .filter((r) => !rules.hiddenIds.has(r.id) && publicOnInvitePage(rules.authors.get(r.userId), rules.today))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, max);
}

/** Third stat tile: how you get in. */
export function inviteJoinTile(mode: InviteMode) {
  return mode === "ask" ? { value: "Ask", label: "Owner approves you" } : { value: "Free", label: "To join, no approval" };
}

/** "How it works" tiles. Public crews never mention a weekly target. */
export function inviteSteps(mode: InviteMode) {
  return [
    mode === "ask" ? { title: "Ask to join", text: "The owner approves you" } : { title: "Join the crew", text: "You're in right away" },
    { title: "Check in with a 5-sec video", text: "Workout, walk or meal" },
    { title: "Keep the streak going", text: "The crew sees you show up" },
  ] as const;
}

export function firstName(name: string | null | undefined) {
  return (name ?? "").trim().split(/\s+/)[0] ?? "";
}

/** "0:05" from seconds. */
export function clipLength(seconds: number): string | null {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.max(1, Math.round(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export const INVITE_FALLBACK_DESCRIPTION = "Check in with a 5-second video and keep your streak going with the crew.";

/** Share preview text: the crew's name and About, no emoji. */
export function inviteShareText(name: string | null | undefined, about: string | null | undefined) {
  const crew = (name ?? "").trim();
  const text = (about ?? "").trim();
  return {
    title: crew ? `Join ${crew} on Pactara` : "Join a crew on Pactara",
    description: text || INVITE_FALLBACK_DESCRIPTION,
  };
}

export type CrewInvitePage = {
  id: string;
  name: string;
  about: string | null;
  coverUrl: string | null;
  access: { label: string; icon: "globe" | "lock" | "user-plus" };
  mode: InviteMode;
  daysToGo: number | null;
  memberCount: number;
  checkInsThisWeek: number;
  inviter: { firstName: string; avatarUrl: string | null } | null;
  faces: { firstName: string; avatarUrl: string | null; color: string }[];
  clips: { id: string; kind: "video" | "photo"; imageUrl: string | null; videoUrl: string | null; firstName: string; avatarUrl: string | null; color: string }[];
};
