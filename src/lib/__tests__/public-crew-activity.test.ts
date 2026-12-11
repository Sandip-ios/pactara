import { describe, expect, it } from "vitest";
import { announcedMilestone } from "../badges";
import { publicCrewActivityKindHidden } from "../public-crew";

describe("public crew activity", () => {
  it("hides joins and pact items in public crews only", () => {
    for (const k of ["join", "pact_signed", "pact_complete"]) {
      expect(publicCrewActivityKindHidden(k, true)).toBe(true);
      expect(publicCrewActivityKindHidden(k, false)).toBe(false);
    }
    expect(publicCrewActivityKindHidden("checkin", true)).toBe(false);
  });

  it("announces only the highest milestone reached at once", () => {
    expect(announcedMilestone([1, 3], true)).toBe(3);
    expect(announcedMilestone([1, 3, 7], false)).toBe(7);
    expect(announcedMilestone([3], true)).toBe(3);
  });

  it("never announces the 1-day badge in public crews", () => {
    expect(announcedMilestone([1], true)).toBeNull();
    expect(announcedMilestone([1], false)).toBe(1);
    expect(announcedMilestone([], false)).toBeNull();
  });
});
