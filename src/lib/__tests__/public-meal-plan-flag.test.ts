import { describe, expect, it, vi } from "vitest";

let flag = false;
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { enabled: flag } }) }) }) }),
  },
}));

describe("shared meal plan availability", () => {
  it("is unavailable when meal plans are switched off", async () => {
    const { loadPublicMealPlan } = await import("../meal-plans/public-meal-plan.server");
    flag = false;
    expect(await loadPublicMealPlan("classic-lean", null)).toBeNull();
    flag = true;
    expect((await loadPublicMealPlan("classic-lean", null))?.name).toBe("Classic Lean");
    expect(await loadPublicMealPlan("no-such-plan", null)).toBeNull();
  });
});
