import { describe, expect, it } from "vitest";
import {
  clipLength, daysToGo, daysToGoLabel, inviteClips, inviteJoinTile, inviteMode, inviteParticipants,
  inviteShareText, inviteSteps, publicOnInvitePage, type InviteAuthor, type InviteClipRules,
} from "../crew-invite-page";

describe("days to go", () => {
  it("counts whole days to start_date + duration_days", () => {
    expect(daysToGo("2026-12-01", 30, "2026-12-19")).toBe(12);
    expect(daysToGo("2026-12-01", 30, "2026-12-30")).toBe(1);
    expect(daysToGo("2026-12-19", 60, "2026-12-19")).toBe(60);
  });
  it("crosses a year and a leap day", () => {
    expect(daysToGo("2026-12-20", 60, "2027-01-01")).toBe(48);
    expect(daysToGo("2028-02-01", 30, "2028-02-28")).toBe(3);
  });
  it("hides on the end date, after it, and without an end date", () => {
    expect(daysToGo("2026-12-01", 30, "2026-12-31")).toBeNull();
    expect(daysToGo("2026-12-01", 30, "2027-02-01")).toBeNull();
    expect(daysToGo(null, 30, "2026-12-19")).toBeNull();
    expect(daysToGo("2026-12-01", null, "2026-12-19")).toBeNull();
    expect(daysToGo("not a date", 30, "2026-12-19")).toBeNull();
  });
  it("words one day in the singular", () => {
    expect(daysToGoLabel(1)).toBe("1 day to go");
    expect(daysToGoLabel(57)).toBe("57 days to go");
  });
});

describe("member count", () => {
  const roster = ["pactara", "maya", "jo", "sam"];
  it("leaves the Pactara owner out of a public crew", () => {
    expect(inviteParticipants(true, "pactara", roster)).toEqual(["maya", "jo", "sam"]);
  });
  it("counts the owner in a private crew", () => {
    expect(inviteParticipants(false, "pactara", roster)).toHaveLength(4);
  });
  it("never counts a member twice", () => {
    expect(inviteParticipants(true, "pactara", ["maya", "maya", "pactara"])).toEqual(["maya"]);
  });
});

describe("check-ins shown on the invite page", () => {
  const today = new Date("2026-12-19T12:00:00Z");
  const adultPublic: InviteAuthor = { is_private: false, birthday: "1995-04-02" };
  const authors = new Map<string, InviteAuthor>([
    ["maya", adultPublic],
    ["jo", adultPublic],
    ["sam", adultPublic],
    ["lee", adultPublic],
    ["priv", { is_private: true, birthday: "1990-01-01" }],
    ["teen", { is_private: false, birthday: "2010-06-01" }],
    ["nobirthday", { is_private: false, birthday: null }],
    ["left", adultPublic],
    ["pactara", adultPublic],
  ]);
  const rules = (over: Partial<InviteClipRules> = {}): InviteClipRules => ({
    isPublic: true,
    ownerId: "pactara",
    memberIds: new Set(["maya", "jo", "sam", "lee", "priv", "teen", "nobirthday"]),
    authors,
    hiddenIds: new Set(),
    today,
    ...over,
  });
  const row = (id: string, userId: string, hour: number, path: string | null = `${userId}/${id}.mp4`) => ({
    id, userId, path, createdAt: `2026-12-18T${String(hour).padStart(2, "0")}:00:00Z`,
  });

  it("keeps the 3 newest, newest first", () => {
    const rows = [row("a", "maya", 1), row("b", "jo", 5), row("c", "sam", 3), row("d", "lee", 9)];
    expect(inviteClips(rows, rules()).map((r) => r.id)).toEqual(["d", "b", "c"]);
  });
  it("never shows private, under-18 or unknown-age accounts", () => {
    const rows = [row("a", "priv", 9), row("b", "teen", 8), row("c", "nobirthday", 7), row("d", "maya", 1)];
    expect(inviteClips(rows, rules()).map((r) => r.id)).toEqual(["d"]);
    expect(publicOnInvitePage(authors.get("priv"), today)).toBe(false);
    expect(publicOnInvitePage(authors.get("teen"), today)).toBe(false);
    expect(publicOnInvitePage(undefined, today)).toBe(false);
    expect(publicOnInvitePage({ is_private: null, birthday: "1990-01-01" }, today)).toBe(false);
  });
  it("never shows the Pactara owner account or someone who left", () => {
    const rows = [row("a", "pactara", 9), row("b", "left", 8), row("c", "jo", 2)];
    expect(inviteClips(rows, rules({ memberIds: new Set(["pactara", "jo"]) })).map((r) => r.id)).toEqual(["c"]);
  });
  it("never shows a hidden or reported check-in, or one without media", () => {
    const rows = [row("a", "maya", 9), row("b", "jo", 8, null), row("c", "sam", 2)];
    expect(inviteClips(rows, rules({ hiddenIds: new Set(["a"]) })).map((r) => r.id)).toEqual(["c"]);
  });
  it("shows nothing for invite-only and ask-to-join crews", () => {
    expect(inviteClips([row("a", "maya", 9)], rules({ isPublic: false }))).toEqual([]);
  });
});

describe("wording", () => {
  it("follows how the crew is joined", () => {
    expect(inviteMode("Public")).toBe("public");
    expect(inviteMode("Ask to join")).toBe("ask");
    expect(inviteMode("Invite only")).toBe("invite");
    expect(inviteJoinTile("public")).toEqual({ value: "Free", label: "To join, no approval" });
    expect(inviteJoinTile("ask")).toEqual({ value: "Ask", label: "Owner approves you" });
    expect(inviteSteps("public")[0]).toEqual({ title: "Join the crew", text: "You're in right away" });
    expect(inviteSteps("ask")[0]).toEqual({ title: "Ask to join", text: "The owner approves you" });
  });
  it("never mentions a weekly target, a group or an emoji", () => {
    const all = (["public", "ask", "invite"] as const).flatMap((m) => [
      ...inviteSteps(m).flatMap((s) => [s.title, s.text]), inviteJoinTile(m).value, inviteJoinTile(m).label,
    ]).join(" ");
    expect(all).not.toMatch(/week|group|\p{Extended_Pictographic}/iu);
  });
  it("builds the share preview from the crew name and About", () => {
    expect(inviteShareText("Carnival Ready: Rio 2027", "Get ready for the road.")).toEqual({
      title: "Join Carnival Ready: Rio 2027 on Pactara", description: "Get ready for the road.",
    });
    expect(inviteShareText(null, "  ").title).toBe("Join a crew on Pactara");
    expect(inviteShareText(null, null).description).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it("formats a clip length", () => {
    expect(clipLength(5.2)).toBe("0:05");
    expect(clipLength(71)).toBe("1:11");
    expect(clipLength(NaN)).toBeNull();
  });
});
