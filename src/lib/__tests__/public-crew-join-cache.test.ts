import { describe, expect, it } from "vitest";
import { joinedPublicGroup, pendingAccessLabel, withJoinedGroup, withoutCrew } from "../public-crew-join-cache";
import type { DiscoveryCrew } from "../crew-join";

const crew = { id: "bah", name: "Carnival Ready: Bahamas 2027", about: null, memberCount: 1, limit: null, isPublic: true, daysPerWeek: 4, crewStreak: 0, ownerFirstName: "Pactara", members: [{ firstName: "Ana", avatarUrl: null }], requestId: null, requested: false, isMember: false, coverUrl: "https://x/c.jpg" } as unknown as DiscoveryCrew;
const me = { userId: "u1", firstName: "José", avatarUrl: null, avatarColor: "" };

describe("public crew join cache", () => {
  it("removes the joined crew from Find a crew", () => {
    expect(withoutCrew({ crews: [crew, { ...crew, id: "other" }] }, "bah")?.crews.map((c) => c.id)).toEqual(["other"]);
  });
  it("adds a public member group with the viewer so the crew page renders at once", () => {
    const g = joinedPublicGroup(crew, me);
    expect(g.isPublic).toBe(true);
    expect(g.members.find((m) => m.isYou)?.userId).toBe("u1");
    expect(g.memberCount).toBe(2);
    expect(withJoinedGroup({ groups: [], firstName: "José" }, g).groups.map((x) => x.id)).toEqual(["bah"]);
  });
  it("never labels a loading public crew as invite only", () => {
    expect(pendingAccessLabel(true)?.label).toBe("Public");
    expect(pendingAccessLabel(false)).toBeNull();
  });
});
