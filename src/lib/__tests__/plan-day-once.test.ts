import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { completePlanDay, logPlanWorkout } from "../plan-progress.server";

const result = { slug: "build-muscle", planName: "Build Muscle", completed: false, nextWeek: 1, nextDay: 2 };
const input = { userPlanId: "run", week: 1, day: 1 };

describe("shared plan completion boundary", () => {
  it("uses the atomic action for a finish without a check-in", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: result, error: null });
    const db = { rpc } as unknown as SupabaseClient;
    expect(await completePlanDay(db, input, [], "session")).toEqual(result);
    expect(rpc).toHaveBeenCalledWith("complete_plan_day", { _user_plan_id: "run", _week: 1, _day: 1, _session_id: "session", _check_in_ids: [] });
  });
  it("uses that same action for a later check-in attachment", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: result, error: null });
    const db = { rpc } as unknown as SupabaseClient;
    expect(await logPlanWorkout(db, "owner", input, ["crew-a", "crew-b"])).toEqual(result);
    expect(rpc).toHaveBeenCalledWith("complete_plan_day", { _user_plan_id: "run", _week: 1, _day: 1, _session_id: null, _check_in_ids: ["crew-a", "crew-b"] });
  });
  it("surfaces a failure so Workout done can preserve the check-in fallback", async () => {
    const db = { rpc: vi.fn().mockResolvedValue({ data: null, error: { message: "Completion failed" } }) } as unknown as SupabaseClient;
    await expect(completePlanDay(db, input, [], "session")).rejects.toThrow("Completion failed");
  });
});
