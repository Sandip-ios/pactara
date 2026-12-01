import { describe, expect, it } from "vitest";
import { crewLineParts, pickCrew, renewsFinePrint, summaryTiles, trialEndedHeadline } from "../trial-ended-summary";

describe("trial ended summary", () => {
  it("labels tiles, singular at 1, hides zeros", () => {
    expect(summaryTiles({ daysIn: 46, workouts: 8, crews: 5 }).map((t) => t.label)).toEqual(["days in", "workouts", "crews"]);
    expect(summaryTiles({ daysIn: 1, workouts: 0, crews: 1 })).toEqual([{ value: 1, label: "day in" }, { value: 1, label: "crew" }]);
    expect(summaryTiles({ daysIn: 0, workouts: 1, crews: 0 })).toEqual([{ value: 1, label: "workout" }]);
    expect(summaryTiles({ daysIn: 0, workouts: 0, crews: 0 })).toEqual([]);
  });
  it("words the crew line for 1, 2 and more", () => {
    expect(crewLineParts([])).toBeNull();
    expect(crewLineParts(["Michele"])).toEqual({ bold: "Michele", verb: "checks in with you" });
    expect(crewLineParts(["Michele", "Bertille"])).toEqual({ bold: "Michele and Bertille", verb: "check in with you" });
    expect(crewLineParts(["Michele", "Bertille", "C", "D"])).toEqual({ bold: "Michele, Bertille and 2 more", verb: "check in with you" });
  });
  it("picks the crew with the most other members", () => {
    expect(pickCrew([{ id: "a", others: [1] }, { id: "b", others: [1, 2] }])?.id).toBe("b");
    expect(pickCrew([{ id: "a", others: [] }])).toBeNull();
  });
  it("headline falls back without a name; fine print per plan", () => {
    expect(trialEndedHeadline("Jose")).toEqual({ line1: "Keep showing up,", name: "Jose" });
    expect(trialEndedHeadline(" ")).toEqual({ line1: "Keep showing up", name: null });
    expect(renewsFinePrint("yearly", "$79.99")).toBe("Renews at $79.99 a year. Cancel anytime.");
    expect(renewsFinePrint("monthly", "$12.99")).toBe("Renews at $12.99 a month. Cancel anytime.");
  });
});
