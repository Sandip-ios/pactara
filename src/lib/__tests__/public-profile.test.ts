import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildPublicProfile, canApplyPendingFollow, cleanHandle, handleLookups, profileState, publicProfileHead, type ProfileRow } from "../public-profile";
import { setPendingFollow, setPendingProfileReturn, takePendingFollow, takePendingProfileReturn } from "../pending-follow";

const today = new Date(2026, 10, 29);
const row = (over: Partial<ProfileRow> = {}): ProfileRow => ({
  id: "11111111-2222-4333-8444-555555555555", name: "José Togbe", username: "josetogbe", bio: "Lifting 4x a week.",
  avatar_url: null, birthday: "1990-05-01", is_private: false, app_version: "new", new_version_enabled: true, ...over,
});
const extra = { avatarUrl: "https://x/a.jpg", plan: { name: "Build Muscle", coverUrl: null, week: 3, weeks: 8 }, posts: [{ id: "p1", imageUrl: "https://x/p.jpg" }] };

describe("handle resolution", () => {
  it("matches usernames in any case, and ids only when the handle is a uuid", () => {
    expect(handleLookups("JoseTogbe")).toEqual({ username: "josetogbe", id: null });
    expect(handleLookups("11111111-2222-4333-8444-555555555555").id).toBe("11111111-2222-4333-8444-555555555555");
    expect(cleanHandle("@josetogbe")).toBe("josetogbe");
    expect(cleanHandle("bad handle!")).toBeNull();
  });
});

describe("who is shown", () => {
  it("under 18 is always unavailable, even when public", () => {
    expect(profileState(row({ birthday: "2009-01-01" }), today)).toBe("unavailable");
    expect(profileState(row({ birthday: "2008-11-30" }), today)).toBe("unavailable");
    expect(profileState(row({ birthday: "2008-11-29" }), today)).toBe("public");
  });
  it("unknown, deleted and classic members are unavailable", () => {
    expect(profileState(null, today)).toBe("unavailable");
    expect(profileState(row({ app_version: "classic", username: null }), today)).toBe("unavailable");
    expect(profileState(row({ new_version_enabled: false }), today)).toBe("unavailable");
  });
  it("private returns only the handle and internal follow target: no name, photo, bio, plan or posts", () => {
    const p = buildPublicProfile(row({ is_private: true }), extra, today);
    expect(p).toEqual({ state: "private", id: row().id, username: "josetogbe" });
  });
  it("no birthday is unavailable even when the row says public", () => {
    expect(profileState(row({ birthday: null }), today)).toBe("unavailable");
    expect(buildPublicProfile(row({ birthday: null }), extra, today)).toEqual({ state: "unavailable" });
  });
  it("public carries bio, plan and at most 12 posts", () => {
    const posts = Array.from({ length: 15 }, (_, i) => ({ id: `p${i}`, imageUrl: "u" }));
    const p = buildPublicProfile(row(), { ...extra, posts }, today);
    expect(p.state === "public" && [p.bio, p.plan?.name, p.posts.length, p.firstName]).toEqual(["Lifting 4x a week.", "Build Muscle", 12, "José"]);
  });
  it("unavailable carries nothing about the person", () => {
    expect(buildPublicProfile(row({ birthday: "2012-01-01" }), extra, today)).toEqual({ state: "unavailable" });
  });
});

describe("head tags", () => {
  it("under 18 / unavailable: title Pactara, no image, noindex, no name", () => {
    const head = publicProfileHead("teen", buildPublicProfile(row({ birthday: "2012-01-01" }), extra, today));
    const text = JSON.stringify(head);
    expect(head.meta).toContainEqual({ title: "Pactara" });
    expect(head.meta).toContainEqual({ name: "robots", content: "noindex" });
    expect(text).not.toContain("og:image");
    expect(text).not.toContain("José");
  });
  it("public: name, username, bio and the large profile card", () => {
    const head = publicProfileHead("josetogbe", buildPublicProfile(row(), extra, today));
    expect(head.meta).toContainEqual({ title: "José Togbe (@josetogbe) on Pactara" });
    expect(head.meta).toContainEqual({ name: "twitter:card", content: "summary_large_image" });
    expect(head.meta).toContainEqual({ property: "og:image", content: "https://pactara.lovable.app/api/public/og/profile/josetogbe" });
    expect(JSON.stringify(head)).not.toContain("noindex");
  });
  it("private: generic title, description and preview card with noindex", () => {
    const head = publicProfileHead("busi", buildPublicProfile(row({ is_private: true, name: "Busi Ndlovu", username: "busi" }), extra, today));
    expect(head.meta).toContainEqual({ title: "Pactara" });
    expect(head.meta).toContainEqual({ property: "og:title", content: "Pactara" });
    expect(head.meta).toContainEqual({ name: "description", content: "Work out with your people on Pactara." });
    expect(head.meta).toContainEqual({ name: "robots", content: "noindex" });
    expect(head.meta).toContainEqual({ property: "og:image", content: "https://pactara.lovable.app/api/public/og/profile/busi" });
    expect(head.meta.filter(m => !["og:url"].includes(m.property ?? "")).every(m => !Object.values(m).some(v => v.includes("Busi") || v.includes("@busi")))).toBe(true);
  });
});

describe("pending follow", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  it("is taken once (after signup or login), then gone", () => {
    setPendingFollow("josetogbe");
    expect(takePendingFollow()).toBe("josetogbe");
    expect(takePendingFollow()).toBeNull();
  });
  it("expires after 24 hours", () => {
    setPendingFollow("josetogbe", 0);
    expect(takePendingFollow(86400000 + 1)).toBeNull();
    setPendingFollow("josetogbe", 0);
    expect(takePendingFollow(86400000 - 1)).toBe("josetogbe");
  });
  it("Sign in stores only a profile to open, never a follow", () => {
    setPendingProfileReturn("a0000000-0000-4000-8000-000000000001");
    expect(takePendingFollow()).toBeNull();
    expect(takePendingProfileReturn()).toBe("a0000000-0000-4000-8000-000000000001");
    expect(takePendingProfileReturn()).toBeNull();
  });
  it("is not applied to yourself, under 18 or a blocked pair", () => {
    const pub = buildPublicProfile(row(), extra, today);
    expect(canApplyPendingFollow(pub, "someone-else", false)).toBe(true);
    expect(canApplyPendingFollow(pub, row().id, false)).toBe(false);
    expect(canApplyPendingFollow(pub, "someone-else", true)).toBe(false);
    expect(canApplyPendingFollow(buildPublicProfile(row({ birthday: "2012-01-01" }), extra, today), "someone-else", false)).toBe(false);
    expect(canApplyPendingFollow(buildPublicProfile(row({ is_private: true }), extra, today), "someone-else", false)).toBe(true);
  });
});
