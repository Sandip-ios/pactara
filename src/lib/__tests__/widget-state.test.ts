import { describe, expect, it } from "vitest";
import {
  crewCounts,
  instantAt,
  joinNames,
  leftLong,
  leftShort,
  links,
  nextMidnight,
  reminderMinutes,
  atRiskMinutes,
  widgetPayload,
  widgetView,
  type WidgetCrew,
  type WidgetInputs,
  type WidgetMember,
} from "../widget-state";

const member = (over: Partial<WidgetMember>): WidgetMember => ({
  userId: over.firstName ?? "u", firstName: "Jade", avatarUrl: null, color: "#7C3AED", isYou: false, in: false, covered: false, inAt: null, ...over,
});
const crewOf = (members: WidgetMember[], over: Partial<WidgetCrew> = {}): WidgetCrew => ({ id: "11111111-1111-1111-1111-111111111111", name: "Morning Crew", members, groupStreak: 9, ...over });
const you = (over: Partial<WidgetMember> = {}) => member({ userId: "me", firstName: "José", isYou: true, ...over });

const plan: NonNullable<WidgetInputs["plan"]> = {
  slug: "build-muscle", name: "Build Muscle", week: 2, day: 2, title: "Lower Body Strength", minutes: "45", moveCount: 3,
  paused: false, restToday: false, tomorrow: { title: "Upper Body Push", minutes: "50" },
};
const meal: NonNullable<WidgetInputs["meal"]> = {
  slug: "classic-lean", name: "Classic Lean", eaten: 2, total: 5, next: { slot: "lunch", label: "Turkey taco bowl", kcal: 520, protein: 34 }, proteinLeft: 85,
};

// 10:00 in New York on Mon Nov 30 2026.
const NOW = new Date("2026-11-30T15:00:00Z");
function inputs(over: Partial<WidgetInputs> = {}): WidgetInputs {
  return {
    now: NOW, today: "2026-11-30", timezone: "America/New_York", reminderTime: "18:00", membershipLapsed: false, running: null,
    crews: [crewOf([you(), member({ userId: "jade", firstName: "Jade" }), member({ userId: "ravi", firstName: "Ravi" })])],
    selectedCrewId: null, endedCrew: null, checkedInToday: false, checkedInAt: null, streak: 12, bestStreak: 21, everCheckedIn: true,
    workoutDoneNotCheckedIn: false, plan: null, completedPlan: null, meal: null, ...over,
  };
}

describe("widget check-in link", () => {
  it("opens the check-in for that crew, marked as coming from the widget", () => {
    expect(links.checkIn("g1")).toBe("pactara://check-in?group=g1&from=widget");
  });

  it("opens the check-in with no crew when the member has none", () => {
    expect(links.checkIn(null)).toBe("pactara://check-in?from=widget");
  });

  it("never routes through the Activity opener", () => {
    expect(links.checkIn("g1")).not.toContain("activity/open");
    expect(links.checkIn(null)).not.toContain("activity/open");
  });
});

describe("widget priority", () => {
  it("membership lapsed beats everything", () => {
    expect(widgetView(inputs({ membershipLapsed: true, running: { startedAt: NOW.toISOString(), title: "Legs" }, checkedInToday: true })).state).toBe("membership");
  });

  it("a running workout comes next, with a live timer and Resume", () => {
    const v = widgetView(inputs({ running: { startedAt: NOW.toISOString(), title: "Lower Body Strength" }, plan }));
    expect(v.state).toBe("workout_running");
    expect(v.small.big).toBe("{timer}");
    expect(v.small.bottom).toMatchObject({ type: "button", button: { label: "Resume", action: { type: "open", url: "pactara://workout/log" } } });
  });

  it("an ended crew shows when no active crew is left", () => {
    expect(widgetView(inputs({ crews: [], endedCrew: { name: "Morning Crew" } })).small.sub).toBe("Morning Crew wrapped up its pact");
  });

  it("checked in with crewmates still out: waiting on them, with Nudge for exactly those people", () => {
    const v = widgetView(inputs({ checkedInToday: true, crews: [crewOf([you({ in: true }), member({ userId: "jade", firstName: "Jade" }), member({ userId: "ravi", firstName: "Ravi" })])] }));
    expect(v.state).toBe("in_waiting");
    expect(v.small.bottom).toMatchObject({ type: "crew", text: "Waiting on Jade, Ravi" });
    expect(v.medium.blocks[0]).toMatchObject({ type: "headline", text: "Waiting on Jade and Ravi" });
    expect(v.medium.footer).toMatchObject({ type: "bar", button: { label: "Nudge them", action: { type: "nudge", userIds: ["jade", "ravi"] } } });
  });

  it("someone resting today is not waited on", () => {
    const v = widgetView(inputs({ checkedInToday: true, crews: [crewOf([you({ in: true }), member({ userId: "jade", in: true }), member({ userId: "ravi", firstName: "Ravi", covered: true })])] }));
    expect(v.state).toBe("day_complete");
  });

  it("all in with meals left is 'in_all'; all in with every meal eaten is day complete", () => {
    const allIn = [crewOf([you({ in: true }), member({ userId: "jade", in: true })])];
    expect(widgetView(inputs({ checkedInToday: true, crews: allIn, meal })).state).toBe("in_all");
    const v = widgetView(inputs({ checkedInToday: true, crews: allIn, meal: { ...meal, eaten: 5, next: null } }));
    expect(v.state).toBe("day_complete");
    expect(v.medium.blocks[0]).toMatchObject({ text: "Workout done. All 5 meals eaten." });
  });

  it("a logged workout without a post asks for the check-in", () => {
    expect(widgetView(inputs({ workoutDoneNotCheckedIn: true, plan })).small.tag).toBe("WORKOUT DONE");
  });

  it("a plan rest day keeps the streak safe, even past the reminder", () => {
    const v = widgetView(inputs({ plan: { ...plan, restToday: true } }), { atRisk: true });
    expect(v.state).toBe("rest_day");
    expect(v.small.bottom).toEqual({ type: "tomorrow", title: "Upper Body Push" });
    expect(v.circular).toEqual({ label: "🌙", sub: "REST", progress: null });
  });

  it("past the reminder and not in: streak at risk, dark style, countdown token", () => {
    const v = widgetView(inputs({ plan }), { atRisk: true });
    expect(v.state).toBe("at_risk");
    expect(v.small).toMatchObject({ bg: "#1C1917", big: "{left}", sub: "left to keep your 12-day streak" });
    expect(v.rectangular).toMatchObject({ line1: "⚠ {LEFT} LEFT", urgent: true });
  });

  it("no streak to lose means no at-risk screen", () => {
    expect(widgetView(inputs({ streak: 0 }), { atRisk: true }).state).toBe("today");
  });

  it("paused and finished plans get their own message", () => {
    expect(widgetView(inputs({ plan: { ...plan, paused: true } })).small.sub).toBe("Build Muscle is paused");
    expect(widgetView(inputs({ completedPlan: { slug: "build-muscle", name: "Build Muscle", weeks: 8 } })).small).toMatchObject({ big: "8 wks", sub: "Build Muscle, done 🎉" });
  });
});

describe("what's next today", () => {
  it("workout plan wins over meal plan on the small widget", () => {
    const v = widgetView(inputs({ plan, meal }));
    expect(v.small).toMatchObject({ tag: "TODAY", big: "12", sub: "Lower Body Strength", mid: "45 min · not in yet" });
  });

  it("meal plan only shows the next meal with Ate it for that slot today", () => {
    const v = widgetView(inputs({ meal }));
    expect(v.small).toMatchObject({ tag: "NEXT MEAL", sub: "Lunch · Turkey taco bowl", mid: "Meal plan only · 2 of 5" });
    expect(v.small.bottom).toMatchObject({ button: { action: { type: "ateIt", slug: "classic-lean", slot: "lunch", eatenOn: "2026-11-30" } } });
  });

  it("new member, ended streak and plain days", () => {
    expect(widgetView(inputs({ everCheckedIn: false, streak: 0, bestStreak: 0 })).small.tag).toBe("DAY 1");
    expect(widgetView(inputs({ streak: 0 })).small.sub).toBe("Your best was 21 days. Start again today.");
    expect(widgetView(inputs()).small.mid).toBe("Any workout counts");
  });

  it("medium picks the board by plans and crew", () => {
    expect(widgetView(inputs({ plan, meal })).medium.head.right).toMatchObject({ type: "faces", text: "0/3" });
    expect(widgetView(inputs({ plan })).medium.footer).toMatchObject({ type: "strip", text: "Morning Crew · 0 of 3 in" });
    expect(widgetView(inputs({ meal })).medium.head.left).toBe("TODAY · CLASSIC LEAN");
    expect(widgetView(inputs()).medium.blocks[0]).toMatchObject({ type: "crew", count: "0 of 3 in" });
    expect(widgetView(inputs({ crews: [] })).medium.head.left).toBe("WELCOME TO PACTARA");
    const solo = widgetView(inputs({ crews: [crewOf([you()], { kind: "solo" })], plan, meal })).medium;
    expect(solo.head.right).toEqual({ type: "text", text: "12 🔥" });
  });

  it("when you're the last one out, the crew moment shows", () => {
    const v = widgetView(inputs({ plan, crews: [crewOf([you(), member({ userId: "jade", in: true }), member({ userId: "ravi", firstName: "Ravi", in: true })])] }));
    expect(v.medium.head.left).toBe("JADE AND RAVI ARE IN");
    expect(v.medium.blocks[0]).toMatchObject({ text: "Your turn. Lower Body Strength.", sub: "Crew streak: 9 days · needs everyone" });
  });

  it("more than one crew mentions the other and points to Edit Widget", () => {
    const other = crewOf([you(), member({ userId: "a" }), member({ userId: "b" }), member({ userId: "c" })], { id: "22222222-2222-2222-2222-222222222222", name: "Evening Lifters" });
    const v = widgetView(inputs({ crews: [...inputs().crews, other] }));
    expect(v.medium.head.chevron).toBe(true);
    expect(v.medium.blocks[0]).toMatchObject({ sub: "Also: Evening Lifters, 0 of 4 in" });
  });

  it("Edit Widget's crew pick is honored", () => {
    const other = crewOf([you(), member({ userId: "a" })], { id: "22222222-2222-2222-2222-222222222222", name: "Evening Lifters" });
    expect(widgetView(inputs({ crews: [...inputs().crews, other], selectedCrewId: other.id })).medium.head.left).toBe("EVENING LIFTERS");
  });

  it("lock screen ring: crew if in a crew, else meals, else streak", () => {
    expect(widgetView(inputs()).circular).toMatchObject({ label: "0/3", sub: "CREW" });
    expect(widgetView(inputs({ crews: [], meal })).circular).toMatchObject({ label: "2/5", sub: "MEALS", progress: 0.4 });
    expect(widgetView(inputs({ crews: [] })).circular).toMatchObject({ label: "12", sub: "STREAK" });
  });
});

describe("payload timing", () => {
  it("switches to at-risk at the reminder time, not before", () => {
    const morning = widgetPayload(inputs({ plan }));
    expect(morning.view.state).toBe("today");
    expect(morning.atRiskView?.state).toBe("at_risk");
    expect(morning.reminderAt).toBe("2026-11-30T23:00:00.000Z");
    expect(morning.midnightAt).toBe("2026-12-01T05:00:00.000Z");
    const evening = widgetPayload(inputs({ plan, now: new Date("2026-11-30T23:30:00Z") }));
    expect(evening.view.state).toBe("at_risk");
    expect(evening.atRiskView).toBeNull();
  });

  it("a 9 AM reminder switches at 6 PM; before that the daytime state shows", () => {
    const noon = widgetPayload(inputs({ plan, reminderTime: "09:00", now: new Date("2026-11-30T17:00:00Z") }));
    expect(noon.view.state).toBe("today");
    expect(noon.atRiskView?.state).toBe("at_risk");
    expect(noon.reminderAt).toBe("2026-11-30T23:00:00.000Z");
    expect(widgetPayload(inputs({ plan, reminderTime: "09:00", now: new Date("2026-11-30T23:00:00Z") })).view.state).toBe("at_risk");
  });

  it("an 8 PM reminder switches at 8 PM", () => {
    const seven = widgetPayload(inputs({ plan, reminderTime: "20:00", now: new Date("2026-12-01T00:30:00Z") }));
    expect(seven.view.state).toBe("today");
    expect(seven.reminderAt).toBe("2026-12-01T01:00:00.000Z");
    expect(widgetPayload(inputs({ plan, reminderTime: "20:00", now: new Date("2026-12-01T01:00:00Z") })).view.state).toBe("at_risk");
    expect(atRiskMinutes("20:00")).toBe(20 * 60);
    expect(atRiskMinutes("09:00")).toBe(18 * 60);
  });

  it("reminder time falls back to 6 PM", () => {
    expect(reminderMinutes(null)).toBe(18 * 60);
    expect(reminderMinutes("bad")).toBe(18 * 60);
    expect(reminderMinutes("07:30")).toBe(450);
  });

  it("midnight and wall-clock instants follow the member's time zone", () => {
    expect(nextMidnight("Europe/Paris", "2026-11-30").toISOString()).toBe("2026-11-30T23:00:00.000Z");
    expect(instantAt("Asia/Tokyo", "2026-11-30", 9 * 60).toISOString()).toBe("2026-11-30T00:00:00.000Z");
  });

  it("countdown wording", () => {
    expect(leftShort(150 * 60_000)).toBe("2h");
    expect(leftShort(47 * 60_000)).toBe("47m");
    expect(leftLong((2 * 60 + 47) * 60_000)).toBe("2H 47M");
  });

  it("no running template once checked in", () => {
    expect(widgetPayload(inputs({ checkedInToday: true })).runningView).toBeNull();
    expect(widgetPayload(inputs()).runningView?.small.sub).toBe("{title}");
  });
});

describe("helpers", () => {
  it("joins names", () => {
    expect(joinNames(["Jade"])).toBe("Jade");
    expect(joinNames(["Jade", "Ravi"])).toBe("Jade and Ravi");
    expect(joinNames(["Jade", "Ravi"], "comma")).toBe("Jade, Ravi");
    expect(joinNames(["A", "B", "C", "D"])).toBe("A, B +2");
  });
  it("counts due members without the covered ones", () => {
    const c = crewCounts(crewOf([you({ in: true }), member({ userId: "j", covered: true }), member({ userId: "r" })]));
    expect(c).toMatchObject({ inCount: 1, due: 2, othersDue: 1 });
  });
});

describe("widget solo by kind and public crews", () => {
  const pub = (members: WidgetMember[]) => crewOf(members, { kind: "group", isPublic: true, groupStreak: 0 });
  it("a one-member group crew is not solo; only kind solo is", () => {
    const one = widgetView(inputs({ crews: [crewOf([you()], { kind: "group" })] }));
    expect(one.medium.head.left).toBe("MORNING CREW");
    const solo = widgetView(inputs({ crews: [crewOf([you()], { kind: "solo" })] }));
    expect(solo.medium.head.left).toBe("WELCOME TO PACTARA");
  });
  it("public crews show '{n} checked in today', never 'x of y' or a crew streak", () => {
    const v = widgetView(inputs({ crews: [pub([you(), member({ userId: "jade", firstName: "Jade", in: true })])] }));
    const json = JSON.stringify(v);
    expect(json).toContain("1 checked in today");
    expect(json).not.toMatch(/\d+ of \d+|Crew streak|\d+\/\d+/);
  });
  it("public crews skip the 'your turn, crew streak' moment and the waiting-on state", () => {
    const others = [member({ userId: "jade", firstName: "Jade", in: true })];
    expect(JSON.stringify(widgetView(inputs({ crews: [pub([you(), ...others])] })))).not.toContain("Crew streak");
    const done = widgetView(inputs({ checkedInToday: true, crews: [pub([you({ in: true }), member({ userId: "ravi", firstName: "Ravi" })])] }));
    expect(done.state).not.toBe("in_waiting");
    expect(JSON.stringify(done)).not.toContain("Whole crew");
  });
});
