import { describe, expect, it } from "vitest";
import { nextSignupStep, signupProgressPercent, signupSteps } from "../new-signup";
import { DEMO_CREWS, demoAnswers, demoSetupResult, parseDemoOptions, planSetupDemoAllowed } from "../plan-setup-demo";
import {
  EMPTY_SETUP_ANSWERS, SIGNUP_PLAN_RANGE, avoidButtonLabel, buildingLines, buildingPhotos, canContinueSetup, chosenSplit, cleanSetupAnswers, crewStepTitle, dietOptions,
  dietPlates, goalOptions, heroAndNext, nextSetupStep, parseSetupSaved, payoffButton, planCards, previousSetupStep, rhythmArc, rhythmOptions, splitPatternLine, setupButton, setupFunnelProps,
  setupProgressPercent, setupQuestions, setupSaveInput, setupSub, setupTitle, splitCardsFor, toggleSetupEquipment, whyButton, whyHeadline, whyRows,
  type SetupAnswers, type SetupOptions, type SetupStep,
} from "../plan-setup-flow";
import type { SetupWant } from "../plan-setup";
import type { PlanGoal } from "../workout-plans";

const ON: SetupOptions = { teen: false, mealsOn: true };
const TEEN: SetupOptions = { teen: true, mealsOn: true };
const full = (o: Partial<SetupAnswers> = {}): SetupAnswers => ({
  want: "both", goal: "muscle", experience: "some", equipment: ["gym"], days: [0, 1, 3, 4], split: null, diet: "classic", avoid: [], dislikes: [], rhythm: "3-meals", ...o,
});
const WANTS: SetupWant[] = ["work", "meals", "both"];
const SPLIT_GOALS: PlanGoal[] = ["muscle", "fat_loss", "glutes", "strength"];
const EASY_GOALS: PlanGoal[] = ["beginner", "run", "mobility"];
const ANSWER: Record<string, (a: SetupAnswers, target: SetupAnswers) => SetupAnswers> = {
  want: (a, t) => ({ ...a, want: t.want }), goal: (a, t) => ({ ...a, goal: t.goal }), experience: (a, t) => ({ ...a, experience: t.experience }),
  equipment: (a, t) => ({ ...a, equipment: t.equipment }), days: (a, t) => ({ ...a, days: t.days }), split: (a) => ({ ...a, split: chosenSplit(a) }),
  diet: (a, t) => ({ ...a, diet: t.diet }), avoid: (a, t) => ({ ...a, avoid: t.avoid }), rhythm: (a, t) => ({ ...a, rhythm: t.rhythm }),
};
/** Answers one question at a time, as a member would, and records every step and where the bar stood. */
function walk(target: SetupAnswers, o: SetupOptions) {
  let a = EMPTY_SETUP_ANSWERS;
  let step: SetupStep = "handoff";
  const steps: SetupStep[] = [];
  const percents: number[] = [];
  for (let guard = 0; guard < 20 && step !== "building"; guard++) {
    steps.push(step);
    percents.push(setupProgressPercent(step, a, o));
    const answer = ANSWER[step];
    if (answer) {
      a = cleanSetupAnswers(answer(a, target), o);
      // The bar may only grow when an answer shortens the path.
      percents.push(setupProgressPercent(step, a, o));
      expect(canContinueSetup(step, a, o), step).toBe(true);
    }
    step = nextSetupStep(step, a, o);
  }
  return { steps, percents, answers: a };
}

describe("plan setup step order", () => {
  it("asks only what each choice needs, in order", () => {
    for (const want of WANTS) for (const goal of [...SPLIT_GOALS, ...EASY_GOALS]) for (const o of [ON, TEEN]) {
      if (o.teen && goal === "fat_loss") continue;
      const { steps } = walk(full({ want, goal }), o);
      const split = SPLIT_GOALS.includes(goal);
      const expected: SetupStep[] = ["handoff", "want", "goal",
        ...(want !== "meals" ? (["experience", "equipment", "days", ...(split ? ["split"] : [])] as SetupStep[]) : []),
        ...(want !== "work" ? (["diet", "avoid", "rhythm"] as SetupStep[]) : [])];
      expect(steps, `${want} ${goal} teen=${o.teen}`).toEqual(expected);
    }
  });
  it("ends on Building, then Why, then the plan", () => {
    const a = full();
    expect(nextSetupStep("rhythm", a, ON)).toBe("building");
    expect(nextSetupStep("split", full({ want: "work" }), ON)).toBe("building");
    expect(nextSetupStep("days", full({ want: "work", goal: "run" }), ON)).toBe("building");
    expect(nextSetupStep("building", a, ON)).toBe("why");
    expect(nextSetupStep("why", a, ON)).toBe("payoff");
  });
  it("goes back one question; the first one returns to the handoff in signup and leaves on the page", () => {
    const a = full();
    expect(previousSetupStep("diet", a, ON, true)).toBe("split");
    expect(previousSetupStep("diet", full({ goal: "run" }), ON, true)).toBe("days");
    expect(previousSetupStep("diet", full({ want: "meals" }), ON, true)).toBe("goal");
    expect(previousSetupStep("want", a, ON, true)).toBe("handoff");
    expect(previousSetupStep("want", a, ON, false)).toBeNull();
    for (const s of ["handoff", "building", "why", "payoff"] as const) expect(previousSetupStep(s, a, ON, true)).toBeNull();
  });
  it("skips the first question and every meal question while meal plans are off", () => {
    const off: SetupOptions = { teen: false, mealsOn: false };
    expect(walk(full({ want: null }), off).steps).toEqual(["handoff", "goal", "experience", "equipment", "days", "split"]);
    expect(setupSaveInput(full({ want: null }), off, "2026-12-25")).toMatchObject({ want: "work" });
    expect(setupSaveInput(full({ want: null }), off, "2026-12-25")).not.toHaveProperty("diet");
  });
  it("continues from signup: finished or skipped goes to the crew step, an invitee goes home", () => {
    for (const band of ["adult", "teen"] as const) {
      expect(nextSignupStep("photo", band, "crew")).toBe("plan");
      expect(nextSignupStep("photo", band, "invited")).toBe("plan");
      expect(nextSignupStep("plan", band, "crew")).toBe("method");
      expect(nextSignupStep("plan", band, "invited")).toBe("plan");
    }
    expect(crewStepTitle(false)).toBe("Now find people to work out with");
    expect(crewStepTitle(true)).toBe("Find people to work out with");
    expect(payoffButton(false)).toBe("Next: find your crew");
    expect(payoffButton(true)).toBe("Go to my feed");
  });
});

describe("the one progress bar", () => {
  it("never goes backward, from the first signup step to the last crew step, on every path", () => {
    for (const want of WANTS) for (const goal of [...SPLIT_GOALS, ...EASY_GOALS]) for (const band of ["adult", "teen"] as const) for (const path of ["invited", "crew"] as const) {
      if (band === "teen" && goal === "fat_loss") continue;
      const o = { teen: band === "teen", mealsOn: true };
      const signup = signupSteps(band, path);
      const plan = walk(full({ want, goal }), o).percents;
      const all = [
        ...signup.slice(0, signup.indexOf("plan")).map((s) => signupProgressPercent(s, band, path)),
        ...plan,
        ...signup.slice(signup.indexOf("plan") + 1).map((s) => signupProgressPercent(s, band, path)),
      ];
      for (let i = 1; i < all.length; i++) expect(all[i]!, `${want} ${goal} ${band} ${path} at ${i}`).toBeGreaterThanOrEqual(all[i - 1]!);
      expect(plan[0]).toBe(38);
      expect(plan.at(-1)).toBe(88);
      expect(Math.max(...all)).toBeLessThanOrEqual(100);
    }
  });
  it("spreads the questions evenly from 38 to 88, and across the whole bar on the page", () => {
    const a = full();
    const q = setupQuestions(a, ON);
    expect(q).toHaveLength(9);
    expect(SIGNUP_PLAN_RANGE).toEqual([38, 88]);
    q.forEach((step, i) => expect(setupProgressPercent(step, a, ON)).toBeCloseTo(38 + (50 * (i + 1)) / 9, 6));
    expect(setupProgressPercent("rhythm", a, ON, [0, 100])).toBe(100);
    expect(setupProgressPercent("want", a, ON, [0, 100])).toBeCloseTo(100 / 9, 6);
  });
});

describe("answers", () => {
  it("under 18: no Lose fat, no Keto, no eating window", () => {
    expect(goalOptions(false).map((g) => g.label)).toEqual(["Build muscle", "Lose fat", "Glutes", "Get stronger", "Get moving again", "Mobility and core", "Run"]);
    expect(goalOptions(true).map((g) => g.value)).not.toContain("fat_loss");
    expect(dietOptions(false).map((d) => d.label)).toEqual(["Classic", "Flexitarian", "Low carb", "Keto", "Paleo", "Pescatarian", "Vegetarian", "Vegan"]);
    expect(dietOptions(true).map((d) => d.value)).not.toContain("keto");
    expect(rhythmOptions(false).map((r) => r.label)).toEqual(["3 meals", "3 and snacks", "2 meals", "Eating window"]);
    expect(rhythmOptions(true).map((r) => r.value)).not.toContain("16-8");
    expect(cleanSetupAnswers(full({ goal: "fat_loss", diet: "keto", rhythm: "16-8" }), TEEN)).toMatchObject({ goal: null, diet: null, rhythm: null });
  });
  it("Just my body clears the others and the others clear it", () => {
    expect(toggleSetupEquipment(["gym", "band"], "none")).toEqual(["none"]);
    expect(toggleSetupEquipment(["none"], "dumbbells")).toEqual(["dumbbells"]);
    expect(toggleSetupEquipment(["gym"], "gym")).toEqual([]);
  });
  it("never preselects anything, and needs an answer before moving on", () => {
    expect(EMPTY_SETUP_ANSWERS).toEqual({ want: null, goal: null, experience: null, equipment: [], days: [], split: null, diet: null, avoid: [], dislikes: [], rhythm: null });
    for (const s of ["want", "goal", "experience", "equipment", "days", "diet", "rhythm"] as const) expect(canContinueSetup(s, EMPTY_SETUP_ANSWERS, ON), s).toBe(false);
    expect(canContinueSetup("avoid", EMPTY_SETUP_ANSWERS, ON)).toBe(true);
  });
  it("shows our pick as the split until they choose one that fits their days", () => {
    expect(chosenSplit(full())).toBe("ul");
    expect(chosenSplit(full({ split: "full" }))).toBe("full");
    // Their choice no longer fits after changing days: back to our pick.
    expect(cleanSetupAnswers(full({ split: "ppl", days: [0, 1, 3, 4] }), ON).split).toBeNull();
    expect(chosenSplit(full({ goal: "run" }))).toBeNull();
    expect(chosenSplit(full({ goal: "glutes", days: [0, 2] }))).toBe("gl");
  });
  it("sends only the answers that were asked", () => {
    expect(setupSaveInput(full({ want: "work", goal: "run", days: [5, 1, 3] }), ON, "2026-12-25")).toEqual({ want: "work", goal: "run", today: "2026-12-25", experience: "some", equipment: ["gym"], days: [1, 3, 5] });
    expect(setupSaveInput(full({ want: "meals", avoid: ["Peanuts"], dislikes: ["Peanut butter", "Kale"], diet: "vegan" }), ON, "2026-12-25"))
      .toEqual({ want: "meals", goal: "muscle", today: "2026-12-25", diet: "vegan", avoid: ["Peanuts"], dislikes: ["Kale"], rhythm: "3-meals" });
    expect(setupSaveInput(full(), ON, "2026-12-25", true)).toMatchObject({ split: "ul", replacePlan: true, avoid: [], dislikes: [] });
    expect(setupSaveInput(full({ rhythm: null }), ON, "2026-12-25")).toBeNull();
  });
});

describe("copy", () => {
  it("titles each question, with Last one. on the final workouts question", () => {
    expect(setupTitle("want", full(), ON)).toEqual(["First, what do you want help with?"]);
    expect(setupTitle("goal", full(), ON)).toEqual(["What's your main goal?"]);
    expect(setupTitle("diet", full(), ON)).toEqual(["Now your food.", "How do you eat?"]);
    expect(setupTitle("diet", full({ want: "meals" }), ON)).toEqual(["How do you like to eat?"]);
    expect(setupTitle("rhythm", full(), ON)).toEqual(["Last one.", "How many meals a day?"]);
    expect(setupTitle("split", full(), ON)).toEqual(["Pick your split"]);
    expect(setupTitle("split", full({ want: "work" }), ON)).toEqual(["Last one.", "Pick your split"]);
    expect(setupTitle("split", full({ days: [6] }), ON)).toEqual(["Here's your split"]);
    expect(setupTitle("days", full({ want: "work", goal: "mobility" }), ON)).toEqual(["Last one.", "Which days can you train?"]);
    expect(setupTitle("days", full({ want: "work" }), ON)).toEqual(["Which days can you train?"]);
  });
  it("picks the line under each title", () => {
    expect(setupSub("equipment", full())).toBe("Pick everything you have.");
    expect(setupSub("days", full())).toBe("Three is plenty to start.");
    expect(setupSub("split", full())).toBe("Aim to train every muscle twice a week. Calves get 4 days, abs get 2.");
    expect(setupSub("avoid", full())).toBe("Tap it and we'll keep it off your plate.");
    const food: Record<PlanGoal, string> = {
      muscle: "Muscle needs protein to grow.", glutes: "Muscle needs protein to grow.", strength: "Eating enough helps you lift more.", fat_loss: "What you eat matters most for losing fat.",
      beginner: "Good food gives you energy to move.", mobility: "Good food helps your body recover.", run: "Food is the fuel for every run.",
    };
    for (const goal of Object.keys(food) as PlanGoal[]) expect(setupSub("diet", full({ goal }))).toBe(food[goal]);
  });
  it("words the buttons", () => {
    expect(setupButton("split", full(), ON)).toBe("Use this split");
    expect(setupButton("rhythm", full(), ON)).toBe("Build my workouts and meals");
    expect(setupButton("rhythm", full({ want: "meals" }), ON)).toBe("Build my meals");
    expect(avoidButtonLabel({ avoid: [], dislikes: [] })).toBe("I eat everything");
    expect(avoidButtonLabel({ avoid: [], dislikes: ["Kale"] })).toBe("Continue");
    expect(setupButton("avoid", full({ avoid: ["Soy"] }), ON)).toBe("Continue");
    expect(setupButton("want", full(), ON)).toBeNull();
    expect(WANTS.map(whyButton)).toEqual(["See my workouts", "See my meals", "See my workouts and meals"]);
  });
  it("words the Building lines", () => {
    expect(buildingLines(full(), ON)).toEqual(["Planning your 4 days", "Choosing your meals", "Your workouts and meals are ready"]);
    expect(buildingLines(full({ want: "work", days: [2] }), ON)).toEqual(["Planning your 1 day", "Picking your workouts", "Your workouts are ready"]);
    expect(buildingLines(full({ want: "meals" }), ON)).toEqual(["Reading your answers", "Choosing your meals", "Your meals are ready"]);
    expect(buildingPhotos(full(), ON, "2026-12-25")).toHaveLength(7);
    expect(new Set(buildingPhotos(full({ want: "work", goal: "run" }), ON, "2026-12-25"))).toEqual(new Set(["run"]));
    expect(buildingPhotos(full({ want: "meals", diet: "vegan" }), ON, "2026-12-25").every((p) => p.startsWith("p_"))).toBe(true);
  });
  it("words the Why headline for every goal", () => {
    expect((["muscle", "fat_loss", "glutes", "strength", "beginner", "mobility", "run"] as PlanGoal[]).map(whyHeadline)).toEqual([
      "Made to help you build muscle", "Made to help you lose fat", "Made to help you build your glutes", "Made to help you get stronger",
      "Made to help you get moving again", "Made to help you move better", "Made to help you go the distance",
    ]);
  });
  const ok = { mealPlan: { avoidsAll: true } };
  const rows = (a: SetupAnswers, o = ON, facts = ok) => whyRows(a, o, facts, "upper");
  it("words the workouts row by goal and how often each muscle is trained", () => {
    expect(rows(full())[0]).toMatchObject({ title: "4 workouts a week", text: "Every muscle gets trained at least twice. That helps it grow more than once a week." });
    expect(rows(full({ split: "one" }))[0]!.text).toBe("Each workout gives a few muscles your full effort, so they get enough work to grow.");
    expect(rows(full({ goal: "fat_loss" }))[0]!.text).toBe("Lifting helps you keep your muscle while you lose fat.");
    expect(rows(full({ goal: "glutes" }))[0]!.text).toBe("Your glutes get trained at least twice, so they get the extra work they need.");
    expect(rows(full({ goal: "glutes", split: "one" }))[0]!.text).toBe("Your glutes get their own work, and the rest of you keeps up.");
    expect(rows(full({ goal: "strength" }))[0]!.text).toBe("You train each muscle at least twice, so you get more practice and can add weight.");
    expect(rows(full({ goal: "strength", split: "one" }))[0]!.text).toBe("You focus on a few lifts each day, so you can add weight over time.");
    expect(rows(full({ goal: "beginner" }))[0]!.text).toBe("Easy sessions you can keep up. Showing up is what makes the difference.");
    expect(rows(full({ goal: "mobility" }))[0]!.text).toBe("Regular practice loosens tight spots and steadies your core.");
    expect(rows(full({ goal: "run" }))[0]!.text).toBe("Easy runs through the week build your endurance without wearing you out.");
    expect(rows(full({ days: [3] }))[0]).toMatchObject({ title: "1 workout a week", text: "One good workout every week is a real start." });
    // Seven days with a split: six workouts and a mobility day.
    expect(rows(full({ days: [0, 1, 2, 3, 4, 5, 6] }))[0]!.title).toBe("6 workouts a week");
    expect(rows(full({ goal: "run", days: [0, 1, 2, 3, 4, 5, 6] }))[0]!.title).toBe("7 workouts a week");
  });
  it("words the meals row by goal, always the simple line under 18, and says so when nothing is safe", () => {
    const text = (goal: PlanGoal, o = ON) => rows(full({ goal }), o)[1]!.text;
    expect(text("muscle")).toBe("Enough protein to repair your muscles and build new ones.");
    expect(text("glutes")).toBe("Enough protein to repair your muscles and build new ones.");
    expect(text("strength")).toBe("Enough food and protein to recover and lift again.");
    expect(text("fat_loss")).toBe("High in protein and vegetables, so you feel full while eating less.");
    expect(text("beginner")).toBe("Simple meals that give you steady energy for your day.");
    expect(text("mobility")).toBe("Simple meals that help your body recover.");
    expect(text("run")).toBe("Fuel for your runs, and food that helps you recover after.");
    for (const goal of ["muscle", "strength", "run"] as PlanGoal[]) expect(text(goal, TEEN)).toBe("Simple meals that give you steady energy for your day.");
    expect(rows(full())[1]!.title).toBe("Meals for your goal");
    expect(rows(full(), ON, { mealPlan: null as never })[1]).toMatchObject({
      title: "Your meals need a closer look",
      text: "We don't have a plan that's safe for everything you avoid yet, so we didn't guess. You can add your own meals any time.",
    });
  });
  it("words the rest row", () => {
    expect(rows(full())[2]).toMatchObject({ title: "3 rest days", text: "Your muscles grow while you rest, so days off are part of the plan." });
    expect(rows(full({ goal: "run" }))[2]!.text).toBe("Days off let your body recover, so you come back ready.");
    expect(rows(full({ days: [0, 1, 2, 3, 4, 5] }))[2]!.title).toBe("1 rest day");
    expect(rows(full({ days: [2] }))[2]).toMatchObject({ title: "Room to grow", text: "One day is easy to keep. Add another when you're ready." });
    expect(rows(full({ days: [0, 1, 2, 3, 4, 5, 6] }))[2]).toMatchObject({ title: "1 easy day", text: "A mobility day gives your body a break and keeps your rhythm." });
    expect(rows(full({ goal: "mobility", days: [0, 1, 2, 3, 4, 5, 6] }))[2]).toMatchObject({ title: "Easy by design", text: "Nothing here should wear you out, so you can keep it up every day." });
  });
  it("workouts only: the third row is about their equipment", () => {
    const third = (equipment: SetupAnswers["equipment"]) => rows(full({ want: "work", equipment }))[2];
    expect(rows(full({ want: "work" })).map((r) => r.key)).toEqual(["workouts", "rest", "gear"]);
    expect(third(["none"])).toMatchObject({ title: "Made for what you have", text: "You don't need any equipment." });
    expect(third(["gym"])!.text).toBe("Every workout uses the gym you already go to.");
    expect(third(["dumbbells", "band"])!.text).toBe("Every workout uses the equipment you already own.");
  });
  it("meals only: says Nothing you don't eat only when the plan really avoids everything", () => {
    const m = (o: Partial<SetupAnswers>, avoidsAll = true) => rows(full({ want: "meals", rhythm: "3-meals-snacks", ...o }), ON, { mealPlan: { avoidsAll } });
    expect(m({}).map((r) => r.title)).toEqual(["Meals for your goal", "A recipe for every meal", "3 and snacks"]);
    expect(m({})[1]!.text).toBe("Ingredients and steps, so you never have to guess what to cook.");
    expect(m({ avoid: ["Peanuts"] })[1]).toMatchObject({ title: "Nothing you don't eat", text: "We picked meals without the foods you told us about." });
    // A food they'd rather skip is still in the plan: the recipe line instead.
    expect(m({ avoid: ["Peanuts"], dislikes: ["Kale"] }, false)[1]!.title).toBe("A recipe for every meal");
    expect(m({})[2]!.text).toBe("Set up around how you like to eat, so it's easier to keep up.");
    expect(rows(full({ want: "meals" }), ON, { mealPlan: null as never })).toHaveLength(1);
  });
  it("puts the plates on the arc by diet and rhythm", () => {
    expect(dietPlates("classic")).toEqual({ breakfast: "p_oats", lunch: "p_flex", snack: "p_snack", dinner: "p_classic" });
    expect(dietPlates("keto")).toEqual({ breakfast: "p_keto", lunch: "p_low", snack: "p_snack", dinner: "p_low" });
    expect(dietPlates("paleo")).toEqual({ breakfast: "p_low", lunch: "p_paleo", snack: "p_snack", dinner: "p_paleo" });
    expect(dietPlates("vegan")).toEqual({ breakfast: "p_oats", lunch: "p_vegan", snack: "p_snack", dinner: "p_vegan" });
    expect(rhythmArc("3-meals", "classic").plates).toHaveLength(3);
    expect(rhythmArc("3-meals-snacks", "pescatarian").plates.map((p) => p.photo)).toEqual(["p_oats", "p_veg", "p_snack", "p_pesc"]);
    expect(rhythmArc("2-meals", "classic").plates).toHaveLength(2);
    const window = rhythmArc("16-8", "classic");
    expect(window.plates).toHaveLength(3);
    expect(window.plates.every((p) => p.t > window.window![0] && p.t < window.window![1])).toBe(true);
    expect(rhythmArc(null, null).plates).toEqual([]);
    // Where the plates sit along the arc (approved positions).
    const at = (r: string) => rhythmArc(r, "classic").plates.map((p) => Math.round(p.t * 100));
    expect(at("3-meals")).toEqual([10, 50, 90]);
    expect(at("3-meals-snacks")).toEqual([6, 36, 66, 94]);
    expect(at("2-meals")).toEqual([32, 74]);
    expect(at("16-8")).toEqual([28, 50, 72]);
    expect(rhythmArc("16-8", "classic").window).toEqual([0.22, 0.78]);
  });
});

describe("the week", () => {
  it("shows a split's whole week under its name, and Full Body keeps its sentence", () => {
    expect(splitPatternLine({ key: "ul", pattern: ["Upper", "Lower", "Upper", "Lower"] })).toBe("Upper · Lower · Upper · Lower");
    expect(splitPatternLine({ key: "ppl", pattern: ["Push", "Pull", "Legs", "Push", "Pull", "Legs", "Mobility"] })).toBe("Push · Pull · Legs · Push · Pull · Legs · Mobility");
    expect(splitPatternLine({ key: "full", pattern: ["Full Body", "Full Body"] })).toBe("Your whole body, every workout");
  });
  it("starts today and names the first workout Today, Tomorrow or its weekday", () => {
    // 2026-12-25 is a Friday.
    const cards = splitCardsFor("ul", [0, 1, 3, 4], "2026-12-25");
    expect(cards.map((c) => c.label)).toEqual(["Today", "Tomorrow", "Sun", "Mon", "Tue", "Wed", "Thu"]);
    expect(cards.map((c) => c.title)).toEqual(["Upper", "Rest", "Rest", "Lower", "Upper", "Rest", "Lower"]);
    expect(heroAndNext(cards)!.hero).toMatchObject({ label: "Today", title: "Upper", photo: "upper", muscles: "Chest, back, shoulders, arms" });
    expect(heroAndNext(cards)!.next.map((c) => c.label)).toEqual(["Sat", "Sun", "Mon", "Tue", "Wed", "Thu"]);
    expect(heroAndNext(splitCardsFor("full", [5], "2026-12-25"))!.hero).toMatchObject({ label: "Tomorrow", title: "Full Body", extras: "+ abs and calves" });
    expect(heroAndNext(splitCardsFor("full", [6], "2026-12-25"))!.hero.label).toBe("Sunday");
    expect(heroAndNext(splitCardsFor("full", [6], "2026-12-25"))!.next.every((c) => c.rest)).toBe(true);
  });
  it("lays a ready-made plan's real days over the member's days", () => {
    const cards = planCards({ trainingDays: [1, 3, 5], days: [{ title: "Run and Walk", minutes: "25 min" }, { title: "Easy Run", minutes: "20" }] }, "run", "2026-12-25");
    expect(heroAndNext(cards)!.hero).toMatchObject({ label: "Tomorrow", title: "Run and Walk", minutes: "25 min", photo: "run" });
    expect(cards.filter((c) => !c.rest).map((c) => [c.title, c.minutes])).toEqual([["Run and Walk", "25 min"], ["Easy Run", "20 min"], ["Run and Walk", "25 min"]]);
    expect(heroAndNext([])).toBeNull();
  });
});

describe("resume", () => {
  it("reopens on the same question with the answers kept", () => {
    const a = full({ diet: null, rhythm: null });
    expect(parseSetupSaved(JSON.parse(JSON.stringify({ step: "diet", answers: a })), ON)).toEqual({ step: "diet", answers: a });
    expect(parseSetupSaved({ step: "handoff", answers: EMPTY_SETUP_ANSWERS }, ON)).toEqual({ step: "handoff", answers: EMPTY_SETUP_ANSWERS });
  });
  it("returns to the last question when it closed while saving or on the result", () => {
    for (const step of ["building", "why", "payoff"] as const) expect(parseSetupSaved({ step, answers: full() }, ON)!.step).toBe("rhythm");
    expect(parseSetupSaved({ step: "why", answers: full({ want: "work", goal: "run" }) }, ON)!.step).toBe("days");
  });
  it("never lands past an unanswered question or on a question that is no longer asked", () => {
    expect(parseSetupSaved({ step: "rhythm", answers: full({ experience: null }) }, ON)!.step).toBe("experience");
    expect(parseSetupSaved({ step: "split", answers: full({ goal: "run" }) }, ON)!.step).toBe("want");
    expect(parseSetupSaved({ step: "diet", answers: full({ diet: "keto" }) }, TEEN)).toMatchObject({ step: "diet", answers: { diet: null } });
  });
  it("ignores anything that isn't a saved setup", () => {
    expect(parseSetupSaved(null, ON)).toBeNull();
    expect(parseSetupSaved({ step: "nope", answers: {} }, ON)).toBeNull();
    expect(parseSetupSaved({ step: "want" }, ON)).toBeNull();
    expect(parseSetupSaved({ step: "want", answers: { want: "everything", days: [9, "x", 2, 2], equipment: ["jetpack", "gym"], avoid: ["Peanuts", "Rocks"] } }, ON))
      .toEqual({ step: "want", answers: { ...EMPTY_SETUP_ANSWERS, days: [2], equipment: ["gym"], avoid: ["Peanuts"] } });
  });
});

describe("funnel", () => {
  it("records only the step key and how they came in, never an answer", () => {
    expect(setupFunnelProps("avoid", "signup")).toEqual({ step: "avoid", entry: "signup" });
    expect(Object.keys(setupFunnelProps("diet", "page"))).toEqual(["step", "entry"]);
  });
});

describe("the preview-only sample", () => {
  it("is refused on the live site, the custom domain and in the phone app", () => {
    for (const host of ["pactara.lovable.app", "pactara.app", "www.pactara.app", "PACTARA.APP", "example.com", "pactara-copy.lovable.app"]) expect(planSetupDemoAllowed(host, false), host).toBe(false);
    for (const host of ["localhost", "127.0.0.1", "id-preview--37deba7f-b522-489e-ac22-b9f9015c4c0a.lovable.app", "id-preview-206--37deba7f-b522-489e-ac22-b9f9015c4c0a.lovable.app"]) {
      expect(planSetupDemoAllowed(host, false), host).toBe(true);
      expect(planSetupDemoAllowed(host, true), host).toBe(false);
    }
  });
  it("reads its options from the URL", () => {
    expect(parseDemoOptions("")).toEqual({ teen: false, invited: false, safe: true, fail: false, slow: false, weekFail: false });
    expect(parseDemoOptions("?teen=1&invited=1&safe=0&fail=1&slow=1&weekfail=1")).toEqual({ teen: true, invited: true, safe: false, fail: true, slow: true, weekFail: true });
  });
  it("makes up a reply from the same rules, and none for meals when nothing is safe", () => {
    const input = setupSaveInput(full(), ON, "2026-12-25")!;
    const reply = demoSetupResult(demoAnswers(input), ON, "2026-12-25", true);
    if (reply.conflict !== null) throw new Error("unexpected conflict");
    expect(reply.workout).toMatchObject({ kind: "split", split: "ul", label: "Upper Lower", days: [4, 0, 1, 3], minutes: 60, equipment: "Full gym" });
    expect(reply.mealPlan?.today.map((m) => m.slot)).toEqual(["breakfast", "lunch", "dinner"]);
    const none = demoSetupResult(demoAnswers(input), ON, "2026-12-25", false);
    expect(none.conflict === null && none.mealPlan).toBeNull();
    const run = demoSetupResult(demoAnswers(setupSaveInput(full({ want: "work", goal: "run" }), ON, "2026-12-25")!), ON, "2026-12-25", true);
    expect(run.conflict === null && run.workout).toMatchObject({ kind: "plan", trainingDays: [0, 1, 3, 4] });
    expect(DEMO_CREWS.length).toBeGreaterThan(0);
  });
});
