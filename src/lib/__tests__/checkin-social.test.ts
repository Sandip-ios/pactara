import { describe, expect, it } from "vitest";
import { checkInSocialFor } from "../checkin-social";

const first = "11111111-1111-1111-1111-111111111111";
const later = "22222222-2222-2222-2222-222222222222";
const primrose = { checkInId: null, userId: "primrose" };
const viewer = { checkInId: later, userId: "viewer" };

/** New cards show no cheer line: what both surfaces share is who cheered and how many. */
function who(reactors: { userId: string }[]) {
  return reactors.map((r) => r.userId);
}

describe("shared Home and Crew check-in social selection", () => {
  it("gives both surfaces the same legacy cheers and comment count", () => {
    const reactions = [primrose, { ...primrose, emoji: "💪" }];
    const comments = [{ checkInId: null }, { checkInId: first }];
    const home = checkInSocialFor(first, first, reactions, comments);
    const crew = checkInSocialFor(first, first, reactions, comments);
    expect(home.reactors.map((r) => r.userId)).toEqual(["primrose"]);
    expect(who(crew.reactors)).toEqual(who(home.reactors));
    expect(crew.commentCount).toBe(home.commentCount);
    expect(home.commentCount).toBe(2);
  });

  it("keeps legacy rows off a later check-in while retaining its own cheer", () => {
    const social = checkInSocialFor(later, first, [primrose, viewer], [{ checkInId: null }, { checkInId: later }]);
    expect(social.reactors.map((r) => r.userId)).toEqual(["viewer"]);
    expect(social.commentCount).toBe(1);
  });

  it("does not copy one crew's social rows onto another crew's check-in", () => {
    const crewA = checkInSocialFor(first, first, [primrose], [{ checkInId: null }]);
    const crewB = checkInSocialFor(first, first, [], []);
    expect(who(crewA.reactors)).toEqual(["primrose"]);
    expect(crewA.commentCount).toBe(1);
    expect(crewB.reactors).toEqual([]);
    expect(crewB.commentCount).toBe(0);
  });

  it("counts each person once across legacy and scoped cheers", () => {
    const social = checkInSocialFor(first, first, [
      primrose,
      { checkInId: first, userId: "maya" },
      { checkInId: first, userId: "viewer" },
    ], []);
    expect(social.reactors).toHaveLength(3);
    expect(who(social.reactors)).toEqual(["primrose", "maya", "viewer"]);
  });
});
