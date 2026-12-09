import { describe, expect, it, vi } from "vitest";

// Any database or push call would mean a queue row or pair was written.
vi.mock("@/integrations/supabase/client.server", () => ({
  get supabaseAdmin() {
    throw new Error("database must not be touched");
  },
}));
vi.mock("@/lib/notify.server", () => ({
  filterOptedIn: () => {
    throw new Error("no push");
  },
  pushToUsers: () => {
    throw new Error("no push");
  },
}));

import { PARTNER_MATCHING_RETIRED, searchForPartner } from "@/lib/partners.server";
import { stepsFor } from "@/lib/signup-steps";

describe("partner matching is retired", () => {
  it("searching joins no queue and creates no pair", async () => {
    expect(PARTNER_MATCHING_RETIRED).toBe(true);
    await expect(searchForPartner("u1", { soloGroupId: "s1" })).resolves.toEqual({
      matched: false,
      partnershipId: null,
      instant: false,
      retired: true,
    });
  });
  it("signup without an invite goes straight to creating a crew", () => {
    const steps = stepsFor(false);
    expect(steps).toContain("group");
    expect(steps).not.toContain("method" as never);
  });
  it("only public-crew invite signup skips the personal goal", () => {
    expect(stepsFor(true, true)).not.toContain("personalGoal");
    expect(stepsFor(true, false)).toContain("personalGoal");
    expect(stepsFor(false, true)).toContain("personalGoal");
  });
});
