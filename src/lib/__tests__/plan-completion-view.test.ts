import { describe, expect, it } from "vitest";
import { latestPlanCompletion, type PlanCompletionLog } from "../plan-completion-view";
const log: PlanCompletionLog = { user_plan_id: "run", week: 1, day_number: 1, completed_at: "2026-12-01T02:00:00Z", check_in_id: null };
describe("Home and widget completed-day selection", () => {
  it("shows the finished day, not the next workout, without claiming a check-in", () => {
    expect(latestPlanCompletion([log], "run")).toEqual({ userPlanId: "run", week: 1, day: 1, checkedIn: false });
  });
  it("an attached crew copy changes proof state but not the completed day", () => {
    expect(latestPlanCompletion([log, { ...log, check_in_id: "post" }], "run")).toEqual({ userPlanId: "run", week: 1, day: 1, checkedIn: true });
  });
  it("does not mark a new plan done using another run's completion", () => {
    expect(latestPlanCompletion([log], "new-run")).toBeNull();
  });
  it("selects the latest finished day when two workouts finish on the same day", () => {
    expect(latestPlanCompletion([log, { ...log, day_number: 2, completed_at: "2026-12-01T02:30:00Z" }], "run")?.day).toBe(2);
  });
});
