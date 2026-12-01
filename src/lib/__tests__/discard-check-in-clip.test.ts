import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

// Run the actual route handler with isolated stores, as in free-plan-starts.test.ts.
function discardHandler(scope: Record<string, unknown>): () => Promise<void> {
  const source = readFileSync(new URL("../../routes/_authenticated/check-in.notes.tsx", import.meta.url), "utf8");
  const marker = "const discardClip = ";
  const start = source.indexOf(marker);
  const end = source.indexOf("\n\n  const finishPosted", start);
  if (start < 0 || end < 0) throw new Error("Missing discardClip handler");
  return new Function(...Object.keys(scope), `return ${source.slice(start + marker.length, end).trim().replace(/;$/, "")}`)(...Object.values(scope));
}

describe("discarding a check-in clip to record again", () => {
  it("clears only media and retains the plan day, logged workout, Health workout and crew session", async () => {
    const state = {
      draft: true,
      photo: true,
      planDay: { userPlanId: "gym-upper-lower", week: 1, day: 1 },
      workout: { sessionId: "finished-workout" },
      health: { id: "health-workout" },
      session: { groupIds: ["selected-crew"], returnCrewId: "selected-crew" },
    };
    const original = structuredClone(state);
    const scope = {
      discarding: { current: false },
      clearCheckInDraft: vi.fn(async () => { state.draft = false; }),
      clearCheckInPhoto: vi.fn(() => { state.photo = false; }),
      clearNewCheckIn: vi.fn(() => { state.session.groupIds = []; }),
      clearWorkoutCheckIn: vi.fn(() => { state.workout.sessionId = ""; }),
      clearPlanCheckIn: vi.fn(() => { state.planDay.day = 0; }),
      clearHealthWorkout: vi.fn(() => { state.health.id = ""; }),
      blocker: { reset: vi.fn() },
      navigate: vi.fn().mockResolvedValue(undefined),
    };
    await discardHandler(scope)();
    expect(state).toEqual({ ...original, draft: false, photo: false });
    expect(scope.clearCheckInDraft).toHaveBeenCalledOnce();
    expect(scope.clearCheckInPhoto).toHaveBeenCalledOnce();
    expect(scope.blocker.reset).toHaveBeenCalledOnce();
    expect(scope.navigate).toHaveBeenCalledExactlyOnceWith({ to: "/check-in/camera", replace: true });
    for (const clear of [scope.clearNewCheckIn, scope.clearWorkoutCheckIn, scope.clearPlanCheckIn, scope.clearHealthWorkout]) {
      expect(clear).not.toHaveBeenCalled();
    }
    await discardHandler(scope)();
    expect(scope.navigate).toHaveBeenCalledOnce();
  });
});