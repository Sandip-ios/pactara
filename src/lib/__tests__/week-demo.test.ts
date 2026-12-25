import { describe, expect, it } from "vitest";
import { addDays } from "@/lib/meal-plans/plan-view";
import { isWeekDemoState, WEEK_DEMO_STATES, weekDemo, weekDemoAllowed, type WeekDemoState } from "@/lib/week-demo";
import { mealLayout, weekStartOf } from "@/lib/week-plan";
import { weekDayViews, weekHeader } from "@/lib/week-view";

const DAYS = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"];
const view = (state: WeekDemoState, today: string, c = {}) => { const d = weekDemo(state, today, c); return { d, views: weekDayViews(d.data, { running: false, build: d.build }), header: weekHeader(d.data) }; };

describe("the preview-only Your week sample", () => {
  it("runs on preview hosts only, never the live site or the phone app", () => {
    expect(weekDemoAllowed("id-preview-206--37deba7f-b522-489e-ac22-b9f9015c4c0a.lovable.app", false)).toBe(true);
    expect(weekDemoAllowed("localhost", false)).toBe(true);
    expect(weekDemoAllowed("pactara.lovable.app", false)).toBe(false);
    expect(weekDemoAllowed("pactara.app", false)).toBe(false);
    expect(weekDemoAllowed("localhost", true)).toBe(false);
    expect(isWeekDemoState("plan")).toBe(true);
    expect(isWeekDemoState("nope")).toBe(false);
  });

  it("every state draws seven days on any weekday", () => {
    for (const today of DAYS) for (const s of WEEK_DEMO_STATES) {
      const { views, d } = view(s.key, today);
      expect(views.length, `${s.key} ${today}`).toBe(7);
      expect(views.map((v) => v.date)[0]).toBe(d.data.weekStart);
      for (const v of views) if (v.kind === "workout") expect(v.title.length).toBeGreaterThan(0);
    }
  });

  it("shows each state it names", () => {
    for (const today of DAYS) {
      const t = view("training", today);
      const mine = t.views.find((v) => v.isToday)!;
      expect(mine).toMatchObject({ kind: "workout", status: "today", hero: { eyebrow: "Today", button: { label: "Start" } } });
      expect(mine.hero!.line).toMatch(/8\u00A0exercises · 60\u00A0min$/);
      expect(t.header.count).toMatch(/^\d of 4 workouts done$/);
      expect(t.header.segments.length).toBe(4);

      const r = view("rest", today).views.find((v) => v.isToday)!;
      expect(r).toMatchObject({ kind: "rest", title: "Rest day", rest: { next: "Next: Upper, tomorrow", train: { title: "Feel like training?", line: "Do Upper today and it counts.", button: "Start" } } });

      const m = view("missed", today);
      const missed = m.views.filter((v) => v.status === "missed");
      expect(missed.length).toBe(1);
      expect(missed[0]!.line).toMatch(/^Moved to (Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)$/);
      expect(m.views.find((v) => v.isToday)!.hero!.eyebrow).toMatch(/^Today · moved from /);

      const done = view("done", today);
      expect(done.header.segments.every(Boolean)).toBe(true);
      expect(done.views.find((v) => v.isToday)).toMatchObject({ status: "done", hero: { button: { label: "See workout" } } });
      expect(done.views.find((v) => v.isToday)!.meals.every((x) => x.eaten)).toBe(true);

      const w = view("workouts", today);
      expect(w.views.every((v) => v.meals.length === 0 && v.plates.length === 0)).toBe(true);
      expect(w.views.filter((v) => v.kind === "rest").every((v) => v.expandable === v.isToday)).toBe(true);

      const meals = view("meals", today);
      expect(meals.views.every((v) => v.kind === "meals" && v.title !== "Rest day" && v.hero === null)).toBe(true);
      expect(meals.header).toMatchObject({ count: null, segments: [] });

      const counts: [WeekDemoState, number, number, string][] = [["m1", 1, 0, "wide"], ["m2", 2, 0, "two"], ["m4", 4, 1, "four"], ["m5", 5, 2, "list"], ["m8", 8, 4, "list"]];
      for (const [key, mains, snacks, grid] of counts) {
        const day = view(key, today).views.find((v) => v.isToday)!;
        expect([day.meals.filter((x) => !x.snack).length, day.meals.filter((x) => x.snack).length]).toEqual([mains, snacks]);
        expect(mealLayout(mains, snacks).grid).toBe(grid);
      }
      expect(view("m1", today).views.find((v) => v.isToday)!.line).toMatch(/1\u00A0meal$/);

      const long = view("long", today).views.find((v) => v.isToday)!;
      expect(long.meals.every((x) => x.photo === null)).toBe(true);
      expect(long.exercises!.every((e) => e.image === null)).toBe(true);

      expect(view("seven", today).header.segments.length).toBe(7);

      const plan = view("plan", today);
      expect(plan.views.find((v) => v.isToday)).toMatchObject({ kind: "workout", title: "Run and Walk", item: { kind: "plan", week: 5, day: 1 } });
      expect(plan.views.filter((v) => v.status === "done").every((v) => v.item?.kind === "plan" && v.item.week <= 4)).toBe(true);

      const past = view("past", today);
      expect(past.d.data.weekStart).toBe(addDays(weekStartOf(today), -7));
      expect(past.views.some((v) => v.status === "missed" && v.line === "")).toBe(true);
      expect(past.views.every((v) => v.kind !== "workout" || v.hero!.button.label === "See workout")).toBe(true);
      const next = view("next", today);
      expect(next.d.data.weekStart).toBe(addDays(weekStartOf(today), 7));
      expect(next.views.every((v) => !v.canPlay && (v.kind !== "workout" || (v.status === "upcoming" && v.hero!.button.label === "See workout")))).toBe(true);
    }
  });

  it("stopping one part leaves the other; training in the sample marks today done", () => {
    const today = "2026-12-30";
    expect(weekDemo("training", today, { stopped: { workouts: true, meals: false } }).data).toMatchObject({ workouts: null, hasMeals: true });
    expect(weekDemo("training", today, { stopped: { workouts: false, meals: true } }).data).toMatchObject({ workouts: "split", hasMeals: false });
    const trained = view("rest", today, { trained: true }).views.find((v) => v.isToday)!;
    expect(trained).toMatchObject({ kind: "workout", status: "done", title: "Upper" });
  });
});
