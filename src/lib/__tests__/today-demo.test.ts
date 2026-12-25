import { describe, expect, it } from "vitest";
import { parseTodayDemoState, TODAY_DEMO_STATES, todayDemoAllowed, todayDemoView } from "../today-demo";

const days = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];

describe("the preview-only Today sample", () => {
  it("is refused on the live site, the custom domain and in the phone app", () => {
    expect(todayDemoAllowed("pactara.lovable.app", false)).toBe(false);
    expect(todayDemoAllowed("pactara.app", false)).toBe(false);
    expect(todayDemoAllowed("www.pactara.app", false)).toBe(false);
    expect(todayDemoAllowed("localhost", true)).toBe(false);
    expect(todayDemoAllowed("localhost", false)).toBe(true);
    expect(todayDemoAllowed("id-preview-206--37deba7f-b522-489e-ac22-b9f9015c4c0a.lovable.app", false)).toBe(true);
  });

  it("shows every state on any weekday", () => {
    for (const today of days) {
      const v = (s: Parameters<typeof todayDemoView>[0]) => todayDemoView(s, today);
      expect(v("morning")).toMatchObject({ layout: { tiles: ["workout", "meal"], full: false }, workout: { state: "start", title: "Upper" }, meal: { eyebrow: "Breakfast" }, selection: { crew: "single-not-checked" } });
      expect(v("progress")).toMatchObject({ workout: { state: "in-progress", lines: ["In\u00A0progress · 12\u00A0min"] }, meal: { eyebrow: "Next: Lunch" } });
      expect(v("done")).toMatchObject({ workout: { state: "done", lines: ["58 min", "Next: Lower, tomorrow"] }, selection: { crew: "single-checked" } });
      expect(v("rest")).toMatchObject({ workout: { state: "rest", title: "Rest day", lines: ["Next: Upper, tomorrow", expect.stringMatching(/60\u00A0min$/)] }, selection: { crew: "single-covered", cover: "rest" } });
      expect(v("workouts")).toMatchObject({ layout: { tiles: ["workout"], full: true }, meal: null });
      expect(v("meals")).toMatchObject({ layout: { tiles: ["meal"], full: true }, workout: null });
      expect(v("none")).toMatchObject({ layout: { tiles: ["entry"], full: true }, workout: null, meal: null, selection: { crew: "empty" } });
      expect(v("eaten")).toMatchObject({ meal: { state: "done", title: "All eaten" } });
      expect(v("teen").meal!.line).toBe("5 min");
      expect(v("plan")).toMatchObject({ workout: { title: "Run and Walk", tap: "plan" } });
      expect(v("nocrew")).toMatchObject({ selection: { crew: "empty" }, layout: { tiles: ["workout", "meal"] } });
      expect(v("crews")).toMatchObject({ selection: { crew: "multi-partial", missingCrewIds: ["c2", "c3"] } });
    }
  });

  it("Ate it moves on to the next meal", () => {
    expect(todayDemoView("morning", days[0]!, ["breakfast"]).meal).toMatchObject({ eyebrow: "Next: Lunch" });
  });

  it("reads the state from the address, defaulting to the morning", () => {
    expect(parseTodayDemoState("?state=rest")).toBe("rest");
    expect(parseTodayDemoState("?state=nope")).toBe("morning");
    expect(TODAY_DEMO_STATES.map((s) => s.key)).toEqual(["morning", "progress", "done", "rest", "workouts", "meals", "none", "eaten", "teen", "plan", "nocrew", "crews"]);
  });
});
