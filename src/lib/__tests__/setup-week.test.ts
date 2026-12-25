import { describe, expect, it } from "vitest";
import { demoSetupResult } from "@/lib/plan-setup-demo";
import { EMPTY_SETUP_ANSWERS, type SetupAnswers } from "@/lib/plan-setup-flow";
import { LONG_FIRST_NAME, PAYOFF_DEMO_STATES, payoffDemo } from "@/lib/payoff-demo";
import { nextSevenDays, payoffDates, payoffLine, payoffNotes, payoffOpenDay, payoffTitle, payoffWeeks, savedWeek } from "@/lib/setup-week";
import { weekDemo } from "@/lib/week-demo";
import { weekDayViews } from "@/lib/week-view";

// Friday: the seven days run into the next calendar week.
const FRI = "2026-12-25";
const MON = "2026-12-21";
const viewsFrom = (state: Parameters<typeof weekDemo>[0], today: string) =>
  nextSevenDays(payoffWeeks(today).flatMap((week) => { const d = weekDemo(state, today, { week }); return weekDayViews(d.data, { running: false, build: d.build }); }), today);

describe("the setup's last screen", () => {
  it("names them in the title, and not when there is no name", () => {
    expect(payoffTitle("José")).toBe("Here's your plan, José");
    expect(payoffTitle("  ")).toBe("Here's your plan");
  });

  it("writes the line for both, workouts only, meals only and one workout", () => {
    expect(payoffLine({ workouts: 4, meals: true })).toBe("4 workouts a week and meals for every day");
    expect(payoffLine({ workouts: 3, meals: false })).toBe("3 workouts a week");
    expect(payoffLine({ workouts: null, meals: true })).toBe("Meals for every day, starting today");
    expect(payoffLine({ workouts: 1, meals: false })).toBe("1 workout a week");
    expect(payoffLine({ workouts: 1, meals: true })).toBe("1 workout a week and meals for every day");
  });

  it("loads two calendar weeks unless today is a Monday", () => {
    expect(payoffWeeks(FRI)).toEqual(["2026-12-21", "2026-12-28"]);
    expect(payoffWeeks(MON)).toEqual(["2026-12-21"]);
  });

  it("shows seven days from today in date order, today first", () => {
    const days = viewsFrom("training", FRI);
    expect(days.map((d) => d.date)).toEqual(payoffDates(FRI));
    expect(days[0]?.isToday).toBe(true);
    expect(days[0]?.dayLabel).toBe("Today");
    expect(days.slice(1).every((d) => !d.isToday)).toBe(true);
  });

  it("opens today when it has a workout", () => {
    const days = viewsFrom("training", FRI);
    expect(days[0]?.kind).toBe("workout");
    expect(payoffOpenDay(days)).toBe(FRI);
  });

  it("keeps a rest day today closed and opens the first workout after it, named by its day", () => {
    const days = viewsFrom("rest", FRI);
    expect(days[0]?.kind).toBe("rest");
    const open = payoffOpenDay(days);
    expect(open).toBe("2026-12-26");
    expect(days.find((d) => d.date === open)?.hero?.eyebrow).toBe("Saturday 26");
  });

  it("opens today's meals without workouts, and nothing when there is nothing to open", () => {
    const meals = viewsFrom("meals", FRI);
    expect(meals.every((d) => d.kind === "meals")).toBe(true);
    expect(payoffOpenDay(meals)).toBe(FRI);
    expect(payoffOpenDay([])).toBeNull();
  });

  it("gives two meals of the same type their own photos", () => {
    const today = weekDemo("m8", FRI).data.days.find((d) => d.date === FRI)!;
    const snacks = today.meals.filter((m) => m.snack);
    expect(snacks.length).toBeGreaterThan(1);
    expect(new Set(snacks.map((m) => m.photo)).size).toBe(snacks.length);
  });

  it("keeps the old wording for what couldn't be planned", () => {
    expect(payoffNotes({ workout: {}, mealPlan: {} }, "both")).toEqual([]);
    expect(payoffNotes({ workout: {}, mealPlan: null }, "both").map((n) => n.text)).toEqual(["No meals yet: we don't have a plan that's safe for everything you avoid."]);
    expect(payoffNotes({ workout: null, mealPlan: null }, "meals")).toEqual([{ key: "meals", eyebrow: "Your answers are saved", title: "Meals", text: "We don't have a plan that's safe for everything you avoid yet. You can add your own meals any time." }]);
    expect(payoffNotes({ workout: null, mealPlan: null }, "work")).toEqual([{ key: "workouts", eyebrow: "Your answers are saved", title: "Workouts", text: "We couldn't pick a ready-made plan for you yet. You can choose one in Discover any time." }]);
    expect(payoffNotes({ workout: {}, mealPlan: null }, "work")).toEqual([]);
  });
});

describe("the week from the save's own reply (when the real week can't be loaded)", () => {
  const answers: SetupAnswers = { ...EMPTY_SETUP_ANSWERS, want: "both", goal: "muscle", experience: "some", equipment: ["gym"], days: [0, 1, 3, 4], split: "ul", diet: "classic", rhythm: "3-meals-snacks" };
  const reply = demoSetupResult(answers, { teen: false, mealsOn: true }, FRI, true);
  if (reply.conflict) throw new Error("unexpected");

  it("has the workout names and rest days from today, without exercises", () => {
    const days = weekDayViews(savedWeek(reply, answers, FRI), { running: false, build: () => null });
    expect(days.map((d) => d.date)).toEqual(payoffDates(FRI));
    // Fri, Sat, Sun, Mon, Tue, Wed, Thu with training on Mon, Tue, Thu, Fri.
    expect(days.map((d) => d.kind)).toEqual(["workout", "rest", "rest", "workout", "workout", "rest", "workout"]);
    expect(days.every((d) => d.exercises === null)).toBe(true);
    expect(days[0]?.hero?.line).toMatch(/60\u00A0min$/);
    expect(days[0]?.meals.map((m) => m.label)).toEqual(["Breakfast", "Lunch", "Snack", "Dinner"]);
    expect(payoffOpenDay(days)).toBe(FRI);
  });

  it("lays a ready-made plan's days over the training days", () => {
    const a: SetupAnswers = { ...answers, goal: "run", days: [0, 2, 5], split: null, want: "work" };
    const r = demoSetupResult(a, { teen: false, mealsOn: true }, FRI, true);
    if (r.conflict) throw new Error("unexpected");
    const days = weekDayViews(savedWeek(r, a, FRI), { running: false, build: () => null });
    expect(days.filter((d) => d.kind === "workout").map((d) => [d.date, d.title])).toEqual([["2026-12-26", "Run and Walk"], ["2026-12-28", "Easy Run"], ["2026-12-30", "Longer Run"]]);
    expect(days[0]?.kind).toBe("rest");
    expect(payoffOpenDay(days)).toBe("2026-12-26");
  });
});

describe("the sample of the last screen", () => {
  it("has every state, each with seven days from today or its own empty state", () => {
    for (const s of PAYOFF_DEMO_STATES) {
      const d = payoffDemo(s.key, FRI);
      if (s.key === "loading") expect(d.days).toBeNull();
      else if (s.key === "no-plan") { expect(d.days).toEqual([]); expect(d.notes.map((n) => n.key)).toEqual(["workouts"]); }
      else expect(d.days?.map((x) => x.date)).toEqual(payoffDates(FRI));
    }
    expect(payoffDemo("long", FRI).firstName).toBe(LONG_FIRST_NAME);
    expect(payoffDemo("seven", FRI).days?.every((d) => d.kind === "workout")).toBe(true);
    expect(payoffDemo("workouts", FRI).days?.every((d) => d.meals.length === 0)).toBe(true);
    expect(payoffDemo("no-meals", FRI).notes.map((n) => n.key)).toEqual(["no-meals"]);
    expect(payoffDemo("failed", FRI).days?.every((d) => d.exercises === null)).toBe(true);
  });
});
