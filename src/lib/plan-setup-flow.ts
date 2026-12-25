/**
 * Plan setup screens (new-version signup, after the profile photo): which
 * steps a member sees, the one progress scale, what each screen says and
 * which photos it shows. Pure: no React, no I/O.
 */
import { cleanDislikes, mealDietOptions, mealRhythmOptions } from "@/lib/meal-quiz";
import type { MealSlot } from "@/lib/meal-plans/types";
import type { Experience } from "@/lib/plan-quiz";
import { isSplitGoal, wantsMeals, wantsWorkouts, type SetupWant } from "@/lib/plan-setup";
import {
  aimLine, isSplitOffered, offeredSplits, recommendedSplit, splitCounts, splitWeek, splitWeekday, trainingOrder,
  type SplitExperience, type SplitGoal, type SplitKey, type SplitOffer, type SplitPart, type SplitToday,
} from "@/lib/training-split";
import type { EquipmentKey, PlanGoal } from "@/lib/workout-plans";

export type SetupQuestion = "want" | "goal" | "experience" | "equipment" | "days" | "split" | "diet" | "avoid" | "rhythm";
export type SetupStep = "handoff" | SetupQuestion | "building" | "why" | "payoff";
export const SETUP_QUESTIONS: SetupQuestion[] = ["want", "goal", "experience", "equipment", "days", "split", "diet", "avoid", "rhythm"];
export const SETUP_STEPS: SetupStep[] = ["handoff", ...SETUP_QUESTIONS, "building", "why", "payoff"];
export const isSetupStep = (v: unknown): v is SetupStep => typeof v === "string" && (SETUP_STEPS as string[]).includes(v);

export type SetupAnswers = {
  want: SetupWant | null;
  goal: PlanGoal | null;
  experience: Experience | null;
  equipment: EquipmentKey[];
  /** Weekdays, 0 = Monday … 6 = Sunday. */
  days: number[];
  split: SplitKey | null;
  diet: string | null;
  /** Allergies and restrictions they tapped; empty = they eat everything. */
  avoid: string[];
  dislikes: string[];
  rhythm: string | null;
};
export const EMPTY_SETUP_ANSWERS: SetupAnswers = { want: null, goal: null, experience: null, equipment: [], days: [], split: null, diet: null, avoid: [], dislikes: [], rhythm: null };
/** teen: under 18. mealsOn: meal plans are switched on for this member. */
export type SetupOptions = { teen: boolean; mealsOn: boolean };

/** With meal plans off the first question is skipped and the setup is workouts only. */
export const setupWant = (a: Pick<SetupAnswers, "want">, o: SetupOptions): SetupWant | null => (o.mealsOn ? a.want : "work");

/**
 * The questions this member answers, in order. Answers not given yet count as
 * the longest path (both, a split goal), so the bar never jumps backward.
 */
export function setupQuestions(a: SetupAnswers, o: SetupOptions): SetupQuestion[] {
  const want = setupWant(a, o) ?? "both";
  const out: SetupQuestion[] = o.mealsOn ? ["want", "goal"] : ["goal"];
  if (wantsWorkouts(want)) {
    out.push("experience", "equipment", "days");
    if (!a.goal || isSplitGoal(a.goal)) out.push("split");
  }
  if (wantsMeals(want)) out.push("diet", "avoid", "rhythm");
  return out;
}

/** The step after this one; the last question leads to Building. */
export function nextSetupStep(step: SetupStep, a: SetupAnswers, o: SetupOptions): SetupStep {
  const q = setupQuestions(a, o);
  if (step === "handoff") return q[0]!;
  if (step === "building") return "why";
  if (step === "why" || step === "payoff") return "payoff";
  return q[q.indexOf(step) + 1] ?? "building";
}
/** The step Back goes to; null leaves the setup (first question without a handoff screen) or has no Back. */
export function previousSetupStep(step: SetupStep, a: SetupAnswers, o: SetupOptions, hasHandoff: boolean): SetupStep | null {
  if (step === "handoff" || step === "building" || step === "why" || step === "payoff") return null;
  const q = setupQuestions(a, o);
  const i = q.indexOf(step);
  return i > 0 ? q[i - 1]! : hasHandoff ? "handoff" : null;
}
export const isLastQuestion = (step: SetupStep, a: SetupAnswers, o: SetupOptions) => setupQuestions(a, o).at(-1) === step;

/** Handoff and question range on the one signup bar; the standalone page uses the whole bar. */
export const SIGNUP_PLAN_RANGE: [number, number] = [38, 88];
export function setupProgressPercent(step: SetupStep, a: SetupAnswers, o: SetupOptions, range: [number, number] = SIGNUP_PLAN_RANGE): number {
  const [from, to] = range;
  if (step === "handoff") return from;
  const q = setupQuestions(a, o);
  const i = q.indexOf(step as SetupQuestion);
  return i < 0 ? to : from + ((to - from) * (i + 1)) / q.length;
}

/* --------------------------------- answers --------------------------------- */

export const GOAL_OPTIONS: { value: PlanGoal; label: string; hint: string; photo: string; y: number }[] = [
  { value: "muscle", label: "Build muscle", hint: "Look and feel stronger", photo: "muscle", y: 18 },
  { value: "fat_loss", label: "Lose fat", hint: "Keep your muscle", photo: "fat", y: 10 },
  { value: "glutes", label: "Glutes", hint: "Stronger glutes", photo: "glutes", y: 6 },
  { value: "strength", label: "Get stronger", hint: "Lift more", photo: "strong", y: 3 },
  { value: "beginner", label: "Get moving again", hint: "An easy start", photo: "move", y: 4 },
  { value: "mobility", label: "Mobility and core", hint: "Loosen up, steadier back", photo: "mob", y: 34 },
  { value: "run", label: "Run", hint: "Your first 5K or 10K", photo: "run", y: 4 },
];
/** Under 18: "Lose fat" is left out. */
export const goalOptions = (teen: boolean) => (teen ? GOAL_OPTIONS.filter((g) => g.value !== "fat_loss") : GOAL_OPTIONS);
export const GOAL_PHOTO: Record<PlanGoal, string> = { muscle: "muscle", fat_loss: "fat", glutes: "glutes", strength: "strong", beginner: "move", mobility: "mob", run: "run" };

export const WANT_OPTIONS: { value: SetupWant; label: string; hint: string }[] = [
  { value: "work", label: "Workouts", hint: "Know what to train each day" },
  { value: "meals", label: "Meals", hint: "Know what to eat for your goal" },
  { value: "both", label: "Both", hint: "Food fuels your training" },
];
export const EXPERIENCE_OPTIONS: { value: Experience; label: string; hint: string; photo: string }[] = [
  { value: "new", label: "I'm new", hint: "Or it has been a long time", photo: "bar1" },
  { value: "some", label: "On and off", hint: "I know some moves", photo: "bar2" },
  { value: "regular", label: "I train regularly", hint: "Most weeks for 6+ months", photo: "bar3" },
];
export const EQUIPMENT_OPTIONS: { value: EquipmentKey; label: string; photo: string }[] = [
  { value: "gym", label: "Full gym", photo: "gym" },
  { value: "dumbbells", label: "Dumbbells", photo: "db" },
  { value: "kettlebell", label: "Kettlebell", photo: "kb" },
  { value: "band", label: "Mini band", photo: "band" },
  { value: "none", label: "Just my body", photo: "mat" },
];
/** "Just my body" clears the others and the others clear it. */
export function toggleSetupEquipment(picked: readonly EquipmentKey[], key: EquipmentKey): EquipmentKey[] {
  if (key === "none") return picked.includes("none") ? [] : ["none"];
  const rest = picked.filter((k) => k !== "none");
  return rest.includes(key) ? rest.filter((k) => k !== key) : [...rest, key];
}
export const toggleSetupDay = (days: readonly number[], d: number) => (days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort((x, y) => x - y));
export const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];
export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const DAY_SHORT = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const daysCountLine = (n: number) => (n <= 0 ? "Tap your days" : n === 1 ? "1 day a week" : `${n} days a week`);

const DIET_HINT: Record<string, string> = {
  classic: "All food groups", flexitarian: "Mostly plants, some meat", "low-carb": "Less sugar, grains and pasta", keto: "Very low carb",
  paleo: "Meat and veg, nothing refined", pescatarian: "Fish and seafood, no other meat", vegetarian: "No meat or fish", vegan: "Plants only",
};
export const DIET_PLATE: Record<string, string> = {
  classic: "p_classic", flexitarian: "p_flex", "low-carb": "p_low", keto: "p_keto", paleo: "p_paleo", pescatarian: "p_pesc", vegetarian: "p_veg", vegan: "p_vegan",
};
/** Under 18: no Keto. */
export const dietOptions = (teen: boolean) => mealDietOptions(teen).map((d) => ({ value: d.value, label: d.label, hint: DIET_HINT[d.value] ?? d.hint, photo: DIET_PLATE[d.value] ?? "p_classic" }));
export const dietLabel = (diet: string | null) => mealDietOptions(false).find((d) => d.value === diet)?.label ?? "";

export const AVOID_TILES: { value: string; photo: string }[] = [
  { value: "Shellfish", photo: "i_shell" }, { value: "Fish", photo: "i_fish" }, { value: "Gluten", photo: "i_bread" }, { value: "Dairy", photo: "i_dairy" },
  { value: "Tree nuts", photo: "i_nuts" }, { value: "Peanuts", photo: "i_peanut" }, { value: "Soy", photo: "i_soy" }, { value: "Eggs", photo: "i_egg" },
];
export const AVOID_CHIPS = ["Halal", "Kosher", "No pork", "No alcohol", "Sesame", "Mustard"];
export const toggleItem = (list: readonly string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
export const avoidButtonLabel = (a: Pick<SetupAnswers, "avoid" | "dislikes">) => (a.avoid.length + a.dislikes.length === 0 ? "I eat everything" : "Continue");

const RHYTHM_COPY: Record<string, { label: string; hint: string }> = {
  "3-meals": { label: "3 meals", hint: "Breakfast, lunch, dinner" },
  "3-meals-snacks": { label: "3 and snacks", hint: "A snack in between" },
  "2-meals": { label: "2 meals", hint: "Two bigger meals" },
  "16-8": { label: "Eating window", hint: "All within 8 hours" },
};
/** Under 18: no eating window. */
export const rhythmOptions = (teen: boolean) => mealRhythmOptions(teen).map((r) => ({ value: r.value, ...(RHYTHM_COPY[r.value] ?? { label: r.label, hint: r.hint }) }));
export const rhythmLabel = (rhythm: string | null) => (rhythm ? RHYTHM_COPY[rhythm]?.label ?? "" : "");

/** Plates by diet, in the order breakfast, lunch, snack, dinner. */
const DIET_PLATES: Record<string, [string, string, string, string]> = {
  classic: ["oats", "flex", "snack", "classic"], flexitarian: ["oats", "veg", "snack", "flex"], "low-carb": ["keto", "low", "snack", "low"], keto: ["keto", "low", "snack", "low"],
  paleo: ["low", "paleo", "snack", "paleo"], pescatarian: ["oats", "veg", "snack", "pesc"], vegetarian: ["oats", "veg", "snack", "veg"], vegan: ["oats", "vegan", "snack", "vegan"],
};
export function dietPlates(diet: string | null): { breakfast: string; lunch: string; snack: string; dinner: string } {
  const [b, l, s, d] = DIET_PLATES[diet ?? "classic"] ?? DIET_PLATES["classic"]!;
  return { breakfast: `p_${b}`, lunch: `p_${l}`, snack: `p_${s}`, dinner: `p_${d}` };
}
export type ArcPlate = { photo: string; t: number };
/** Plates on the morning-to-night arc for a rhythm (t: 0 = morning, 1 = night); `window` is the eating window. */
export function rhythmArc(rhythm: string | null, diet: string | null): { plates: ArcPlate[]; window: [number, number] | null } {
  const p = dietPlates(diet);
  if (rhythm === "3-meals") return { plates: [{ photo: p.breakfast, t: 0.1 }, { photo: p.lunch, t: 0.5 }, { photo: p.dinner, t: 0.9 }], window: null };
  if (rhythm === "3-meals-snacks") return { plates: [{ photo: p.breakfast, t: 0.06 }, { photo: p.lunch, t: 0.36 }, { photo: p.snack, t: 0.66 }, { photo: p.dinner, t: 0.94 }], window: null };
  if (rhythm === "2-meals") return { plates: [{ photo: p.lunch, t: 0.32 }, { photo: p.dinner, t: 0.74 }], window: null };
  if (rhythm === "16-8") return { plates: [{ photo: p.breakfast, t: 0.28 }, { photo: p.lunch, t: 0.5 }, { photo: p.dinner, t: 0.72 }], window: [0.22, 0.78] };
  return { plates: [], window: null };
}
export function slotPlate(slot: MealSlot, diet: string | null): string {
  const p = dietPlates(diet);
  return slot === "breakfast" ? p.breakfast : slot === "lunch" ? p.lunch : slot === "dinner" ? p.dinner : p.snack;
}
export const SLOT_LABEL: Record<MealSlot, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack1: "Snack", snack2: "Snack" };
/** Today's slots for a rhythm, used when the plan's own list isn't known (the sample flow). */
export function rhythmSlots(rhythm: string | null): MealSlot[] {
  return rhythm === "3-meals-snacks" ? ["breakfast", "lunch", "snack1", "dinner"] : rhythm === "2-meals" ? ["lunch", "dinner"] : ["breakfast", "lunch", "dinner"];
}

/** Splits offered for the picked days; null before days are picked or for the easy goals. */
export function setupSplitOffers(a: SetupAnswers): SplitOffer[] {
  if (!a.goal || !isSplitGoal(a.goal) || a.days.length === 0) return [];
  return offeredSplits(a.days.length, a.goal as SplitGoal, a.experience as SplitExperience | null);
}
/** The split shown as chosen: theirs when it still fits their days, else our pick. */
export function chosenSplit(a: SetupAnswers): SplitKey | null {
  if (!a.goal || !isSplitGoal(a.goal) || a.days.length === 0) return null;
  if (a.split && isSplitOffered(a.split, a.days.length)) return a.split;
  return recommendedSplit(a.days.length, a.goal as SplitGoal, a.experience as SplitExperience | null);
}

/** The line under a split's name: the whole week in order; Full Body keeps its sentence. */
export const splitPatternLine = (offer: Pick<SplitOffer, "key" | "pattern">) => (offer.key === "full" ? "Your whole body, every workout" : offer.pattern.join(" · "));

/** Drops answers the member can no longer have (under-18 limits, a split that no longer fits, unused paths). */
export function cleanSetupAnswers(a: SetupAnswers, o: SetupOptions): SetupAnswers {
  const goal = a.goal && goalOptions(o.teen).some((g) => g.value === a.goal) ? a.goal : null;
  const diet = a.diet && dietOptions(o.teen).some((d) => d.value === a.diet) ? a.diet : null;
  const rhythm = a.rhythm && rhythmOptions(o.teen).some((r) => r.value === a.rhythm) ? a.rhythm : null;
  const next = { ...a, goal, diet, rhythm, dislikes: cleanDislikes(a.dislikes, a.avoid) };
  return { ...next, split: next.split && chosenSplit(next) === next.split ? next.split : null };
}

/** True when this question has what it needs to move on. */
export function canContinueSetup(step: SetupStep, a: SetupAnswers, o: SetupOptions): boolean {
  switch (step) {
    case "want": return setupWant(a, o) !== null;
    case "goal": return a.goal !== null;
    case "experience": return a.experience !== null;
    case "equipment": return a.equipment.length > 0;
    case "days": return a.days.length > 0;
    case "split": return chosenSplit(a) !== null;
    case "diet": return a.diet !== null;
    case "rhythm": return a.rhythm !== null;
    default: return true;
  }
}
/** The first question still missing an answer; null when everything is answered. */
export function firstOpenQuestion(a: SetupAnswers, o: SetupOptions): SetupQuestion | null {
  return setupQuestions(a, o).find((q) => q !== "avoid" && q !== "split" && !canContinueSetup(q, a, o)) ?? null;
}

export type SetupSaveInput = {
  want: SetupWant; goal: PlanGoal; today: string; experience?: Experience; equipment?: EquipmentKey[]; days?: number[]; split?: SplitKey;
  diet?: string; avoid?: string[]; dislikes?: string[]; rhythm?: string; replacePlan?: boolean;
};
/** What savePlanSetup is sent: only the answers this member was asked. Null while something is missing. */
export function setupSaveInput(a: SetupAnswers, o: SetupOptions, today: string, replacePlan = false): SetupSaveInput | null {
  const want = setupWant(a, o);
  if (!want || !a.goal || firstOpenQuestion(a, o)) return null;
  const out: SetupSaveInput = { want, goal: a.goal, today };
  if (wantsWorkouts(want)) {
    Object.assign(out, { experience: a.experience, equipment: a.equipment, days: [...a.days].sort((x, y) => x - y) });
    const split = chosenSplit(a);
    if (split) out.split = split;
  }
  if (wantsMeals(want)) Object.assign(out, { diet: a.diet, avoid: a.avoid, dislikes: cleanDislikes(a.dislikes, a.avoid), rhythm: a.rhythm });
  if (replacePlan) out.replacePlan = true;
  return out;
}

/* ----------------------------------- copy ----------------------------------- */

const FOOD_SUB: Record<PlanGoal, string> = {
  muscle: "Muscle needs protein to grow.", glutes: "Muscle needs protein to grow.", strength: "Eating enough helps you lift more.",
  fat_loss: "What you eat matters most for losing fat.", beginner: "Good food gives you energy to move.", mobility: "Good food helps your body recover.", run: "Food is the fuel for every run.",
};
/** The heading, one entry per line. */
export function setupTitle(step: SetupStep, a: SetupAnswers, o: SetupOptions): string[] {
  const want = setupWant(a, o);
  const lastOne = want === "work" && isLastQuestion(step, a, o);
  switch (step) {
    case "want": return ["First, what do you want help with?"];
    case "goal": return ["What's your main goal?"];
    case "experience": return ["How much do you train now?"];
    case "equipment": return ["What can you train with?"];
    case "days": return lastOne ? ["Last one.", "Which days can you train?"] : ["Which days can you train?"];
    case "split": {
      const title = setupSplitOffers(a).length === 1 ? "Here's your split" : "Pick your split";
      return lastOne ? ["Last one.", title] : [title];
    }
    case "diet": return want === "meals" ? ["How do you like to eat?"] : ["Now your food.", "How do you eat?"];
    case "avoid": return ["Anything you don't eat?"];
    case "rhythm": return ["Last one.", "How many meals a day?"];
    default: return [];
  }
}
export function setupSub(step: SetupStep, a: SetupAnswers): string | null {
  switch (step) {
    case "equipment": return "Pick everything you have.";
    case "days": return "Three is plenty to start.";
    case "split": return aimLine(a.days.length);
    case "diet": return a.goal ? FOOD_SUB[a.goal] : null;
    case "avoid": return "Tap it and we'll keep it off your plate.";
    default: return null;
  }
}
/** The pinned button's label; null for the screens that move on by themselves. */
export function setupButton(step: SetupStep, a: SetupAnswers, o: SetupOptions): string | null {
  switch (step) {
    case "equipment": case "days": case "diet": return "Continue";
    case "split": return "Use this split";
    case "avoid": return avoidButtonLabel(a);
    case "rhythm": return setupWant(a, o) === "meals" ? "Build my meals" : "Build my workouts and meals";
    default: return null;
  }
}

export function buildingLines(a: SetupAnswers, o: SetupOptions): [string, string, string] {
  const want = setupWant(a, o) ?? "both";
  const n = a.days.length;
  return [
    want === "meals" ? "Reading your answers" : `Planning your ${n} ${n === 1 ? "day" : "days"}`,
    want === "work" ? "Picking your workouts" : "Choosing your meals",
    want === "both" ? "Your workouts and meals are ready" : want === "work" ? "Your workouts are ready" : "Your meals are ready",
  ];
}

const WHY_GOAL: Record<PlanGoal, string> = {
  muscle: "build muscle", fat_loss: "lose fat", glutes: "build your glutes", strength: "get stronger", beginner: "get moving again", mobility: "move better", run: "go the distance",
};
export const whyHeadline = (goal: PlanGoal) => `Made to help you ${WHY_GOAL[goal]}`;
export const whyButton = (want: SetupWant) => (want === "both" ? "See my workouts and meals" : want === "work" ? "See my workouts" : "See my meals");

export type WhyRow = { key: "workouts" | "meals" | "rest" | "gear" | "avoid" | "rhythm"; photo: string; title: string; text: string };
export type WhyFacts = {
  /** The meal plan that was started; null when nothing is safe for what they avoid. */
  mealPlan: { avoidsAll: boolean } | null;
};

function workoutsRow(a: SetupAnswers, goal: PlanGoal, photo: string): WhyRow {
  const n = a.days.length;
  const split = isSplitGoal(goal) ? chosenSplit(a) : null;
  const shown = split && n === 7 ? 6 : n;
  const counts = split ? splitCounts(split, n) : null;
  const twice = (counts?.low ?? 0) >= 2;
  const text = n === 1 ? "One good workout every week is a real start."
    : goal === "muscle" ? (twice ? "Every muscle gets trained at least twice. That helps it grow more than once a week." : "Each workout gives a few muscles your full effort, so they get enough work to grow.")
    : goal === "fat_loss" ? "Lifting helps you keep your muscle while you lose fat."
    : goal === "glutes" ? ((counts?.counts.h ?? 0) >= 2 ? "Your glutes get trained at least twice, so they get the extra work they need." : "Your glutes get their own work, and the rest of you keeps up.")
    : goal === "strength" ? (twice ? "You train each muscle at least twice, so you get more practice and can add weight." : "You focus on a few lifts each day, so you can add weight over time.")
    : goal === "beginner" ? "Easy sessions you can keep up. Showing up is what makes the difference."
    : goal === "mobility" ? "Regular practice loosens tight spots and steadies your core."
    : "Easy runs through the week build your endurance without wearing you out.";
  return { key: "workouts", photo, title: `${shown} ${shown === 1 ? "workout" : "workouts"} a week`, text };
}
function restRow(a: SetupAnswers, goal: PlanGoal): WhyRow {
  const n = a.days.length;
  const split = isSplitGoal(goal);
  if (n === 1) return { key: "rest", photo: "mob", title: "Room to grow", text: "One day is easy to keep. Add another when you're ready." };
  if (n === 7) return split
    ? { key: "rest", photo: "mob", title: "1 easy day", text: "A mobility day gives your body a break and keeps your rhythm." }
    : { key: "rest", photo: "mob", title: "Easy by design", text: "Nothing here should wear you out, so you can keep it up every day." };
  const rest = 7 - n;
  return {
    key: "rest", photo: "mob", title: `${rest} rest ${rest === 1 ? "day" : "days"}`,
    text: goal === "muscle" || goal === "glutes" || goal === "strength" ? "Your muscles grow while you rest, so days off are part of the plan." : "Days off let your body recover, so you come back ready.",
  };
}
function mealsRow(a: SetupAnswers, goal: PlanGoal, o: SetupOptions, facts: WhyFacts): WhyRow {
  if (!facts.mealPlan) return { key: "meals", photo: "p_classic", title: "Your meals need a closer look", text: "We don't have a plan that's safe for everything you avoid yet, so we didn't guess. You can add your own meals any time." };
  const g: PlanGoal = o.teen ? "beginner" : goal;
  const text = g === "muscle" || g === "glutes" ? "Enough protein to repair your muscles and build new ones."
    : g === "strength" ? "Enough food and protein to recover and lift again."
    : g === "fat_loss" ? "High in protein and vegetables, so you feel full while eating less."
    : g === "beginner" ? "Simple meals that give you steady energy for your day."
    : g === "mobility" ? "Simple meals that help your body recover."
    : "Fuel for your runs, and food that helps you recover after.";
  return { key: "meals", photo: dietPlates(a.diet).dinner, title: "Meals for your goal", text };
}
function gearRow(a: SetupAnswers): WhyRow {
  const gym = a.equipment.includes("gym");
  const own: EquipmentKey[] = a.equipment.filter((e) => e !== "none" && e !== "shoes");
  const photo = EQUIPMENT_OPTIONS.find((e) => (own.length ? own.includes(e.value) : e.value === "none"))?.photo ?? "mat";
  return {
    key: "gear", photo, title: "Made for what you have",
    text: own.length === 0 ? "You don't need any equipment." : gym ? "Every workout uses the gym you already go to." : "Every workout uses the equipment you already own.",
  };
}

/** The three rows on the Why screen. `workoutPhoto` is the first workout's picture. */
export function whyRows(a: SetupAnswers, o: SetupOptions, facts: WhyFacts, workoutPhoto: string): WhyRow[] {
  const want = setupWant(a, o) ?? "both";
  const goal = a.goal ?? "muscle";
  if (want === "both") return [workoutsRow(a, goal, workoutPhoto), mealsRow(a, goal, o, facts), restRow(a, goal)];
  if (want === "work") return [workoutsRow(a, goal, workoutPhoto), restRow(a, goal), gearRow(a)];
  const rows: WhyRow[] = [mealsRow(a, goal, o, facts)];
  if (!facts.mealPlan) return rows;
  const avoided = a.avoid.length + a.dislikes.length > 0;
  const plates = dietPlates(a.diet);
  rows.push(avoided && facts.mealPlan.avoidsAll
    ? { key: "avoid", photo: AVOID_TILES.find((t) => a.avoid.includes(t.value))?.photo ?? plates.lunch, title: "Nothing you don't eat", text: "We picked meals without the foods you told us about." }
    : { key: "avoid", photo: plates.lunch, title: "A recipe for every meal", text: "Ingredients and steps, so you never have to guess what to cook." });
  rows.push({ key: "rhythm", photo: plates.breakfast, title: rhythmLabel(a.rhythm), text: "Set up around how you like to eat, so it's easier to keep up." });
  return rows;
}

/* ------------------------------ photos and week ----------------------------- */

export const PART_PHOTO: Record<SplitPart, string> = {
  "Full Body": "full", Upper: "upper", Lower: "legs", Legs: "legs", Quads: "legs", Push: "push", Shoulders: "push", "Shoulders & Arms": "push",
  Pull: "pull", Back: "pull", "Back & Biceps": "pull", Glutes: "glutes", Hamstrings: "ham", Chest: "chest", "Chest & Back": "chest", "Chest & Triceps": "chest",
  Arms: "muscle", Mobility: "mob",
};
/** Where the subject sits when a photo is cropped narrow (object-position x, in %). */
export const PHOTO_X: Record<string, number> = { muscle: 84, fat: 86, glutes: 72, strong: 84, move: 84, mob: 86, run: 88, upper: 14, pull: 40, push: 50, legs: 46, full: 55, chest: 50, ham: 50 };
export const photoX = (name: string) => PHOTO_X[name] ?? 50;
/** Full-height screens crop tighter, so a subject near the edge needs a little more room. */
const TALL_X: Record<string, number> = { glutes: 84 };
export const tallPhotoX = (name: string) => TALL_X[name] ?? photoX(name);
export const photoUrl = (name: string) => `/plan-setup/${name}.webp`;

const PART_MUSCLE_TEXT: Record<SplitPart, string> = {
  "Full Body": "Chest, back, shoulders, arms, legs", Upper: "Chest, back, shoulders, arms", Lower: "Quads, hamstrings, glutes", Legs: "Quads, hamstrings, glutes",
  Push: "Chest, shoulders, triceps", Pull: "Back, biceps", Glutes: "Glutes, hamstrings", Quads: "Quads, glutes", Hamstrings: "Hamstrings, glutes",
  "Chest & Back": "Chest, back", "Shoulders & Arms": "Shoulders, biceps, triceps", "Chest & Triceps": "Chest, triceps", "Back & Biceps": "Back, biceps",
  Chest: "Upper, middle and lower chest", Back: "Lats, upper back, traps", Shoulders: "Front, side and rear delts", Arms: "Biceps, triceps", Mobility: "Hips, back, hamstrings, shoulders",
};
export const partMuscleText = (part: SplitPart) => PART_MUSCLE_TEXT[part];
export function extrasLine(abs: boolean, calves: boolean, plus = "Plus"): string | null {
  return abs && calves ? `${plus} abs and calves` : abs ? `${plus} abs` : calves ? `${plus} calves` : null;
}
/** "Today", "Tomorrow", then the weekday. */
export function dayWord(offset: number, weekday: number, short = false): string {
  return offset === 0 ? "Today" : offset === 1 ? "Tomorrow" : (short ? DAY_SHORT : DAY_NAMES)[weekday] ?? "";
}

export type WeekCard = { offset: number; weekday: number; label: string; title: string; photo: string | null; extras: string | null; minutes: string | null; muscles: string | null; rest: boolean };

/** The split week from today's weekday: seven days, each a workout card or rest. */
export function splitCards(week: readonly SplitToday[], today: string): WeekCard[] {
  const start = splitWeekday(today);
  return Array.from({ length: 7 }, (_, offset): WeekCard => {
    const weekday = (start + offset) % 7;
    const d = week[weekday];
    const base = { offset, weekday, label: dayWord(offset, weekday, true), minutes: null };
    if (!d || d.rest) return { ...base, title: "Rest", photo: null, extras: null, muscles: null, rest: true };
    return { ...base, title: d.part, photo: PART_PHOTO[d.part], extras: d.part === "Mobility" ? null : extrasLine(d.abs, d.calves, "+"), muscles: partMuscleText(d.part), rest: false };
  });
}
/** The week the picked split gives, before it is saved (same rules the save uses). */
export function previewSplitCards(a: SetupAnswers, today: string): WeekCard[] {
  const split = chosenSplit(a);
  if (!split) return [];
  return splitCardsFor(split, a.days, today);
}
export function splitCardsFor(split: SplitKey, days: readonly number[], today: string): WeekCard[] {
  const order = trainingOrder(days, splitWeekday(today));
  const list = splitWeek(split, order);
  if (!list) return [];
  const week: SplitToday[] = Array.from({ length: 7 }, (_, weekday) => {
    const d = list.find((w) => w.weekday === weekday);
    return d ? { rest: false, part: d.part, abs: d.abs, calves: d.calves, calfSets: d.calfSets } : { rest: true };
  });
  return splitCards(week, today);
}
/** A ready-made plan's first week laid over the member's days, from today. */
export function planCards(plan: { trainingDays: readonly number[]; days: readonly { title: string; minutes?: string | null }[] }, goal: PlanGoal, today: string): WeekCard[] {
  const start = splitWeekday(today);
  const order = trainingOrder(plan.trainingDays, start);
  return Array.from({ length: 7 }, (_, offset): WeekCard => {
    const weekday = (start + offset) % 7;
    const i = order.indexOf(weekday);
    const day = i >= 0 && plan.days.length ? plan.days[i % plan.days.length] : undefined;
    const base = { offset, weekday, label: dayWord(offset, weekday, true), extras: null, muscles: null };
    if (!day) return { ...base, title: "Rest", photo: null, minutes: null, rest: true };
    return { ...base, title: day.title, photo: GOAL_PHOTO[goal], minutes: minutesText(day.minutes), rest: false };
  });
}
export const minutesText = (m: string | number | null | undefined) => (m == null || m === "" ? null : /^\d+$/.test(String(m)) ? `${m} min` : String(m));
/** The first workout (today, tomorrow or a weekday) and the six days after it. */
export function heroAndNext(cards: readonly WeekCard[]): { hero: WeekCard; next: WeekCard[] } | null {
  const i = cards.findIndex((c) => !c.rest);
  const hero = cards[i];
  if (!hero) return null;
  return { hero: { ...hero, label: dayWord(hero.offset, hero.weekday) }, next: [...cards.slice(i + 1), ...cards.slice(0, i)].map((c) => ({ ...c, label: DAY_SHORT[c.weekday] ?? c.label })) };
}
/** Long part names use the smaller huge type. */
export const isLongTitle = (title: string) => title.length > 9;
export const payoffButton = (toFeed: boolean) => (toFeed ? "Go to my feed" : "Next: find your crew");
export const crewStepTitle = (skippedPlan: boolean) => (skippedPlan ? "Find people to work out with" : "Now find people to work out with");
export const CREW_STEP_SUB = "Join a crew. They notice when you skip, so you keep showing up.";

/** Seven pictures for the Building screen: the week's workouts, then plates. */
export function buildingPhotos(a: SetupAnswers, o: SetupOptions, today: string): string[] {
  const want = setupWant(a, o) ?? "both";
  const p = dietPlates(a.diet);
  const plates = [p.breakfast, p.lunch, p.dinner, p.snack];
  const goalPhoto = GOAL_PHOTO[a.goal ?? "muscle"];
  const work = wantsWorkouts(want)
    ? (a.goal && isSplitGoal(a.goal) ? previewSplitCards(a, today).filter((c) => !c.rest).map((c) => c.photo ?? goalPhoto) : a.days.map(() => goalPhoto))
    : [];
  const out: string[] = [];
  let w = 0;
  let m = 0;
  for (let i = 0; i < 7; i++) {
    const useWork = wantsMeals(want) ? i % 2 === 0 && w < work.length : true;
    if (useWork && work.length) out.push(work[w++ % work.length]!);
    else if (wantsMeals(want)) out.push(plates[m++ % plates.length]!);
    else out.push(goalPhoto);
  }
  return out;
}

/** Photos the next screens need, so they are warm before the member gets there. */
export function preloadPhotos(step: SetupStep, a: SetupAnswers, o: SetupOptions): string[] {
  switch (nextSetupStep(step, a, o)) {
    case "want": return ["strong", "p_pesc", "muscle", "p_classic"];
    case "goal": return goalOptions(o.teen).map((g) => g.photo);
    case "experience": return ["bar1", "bar2", "bar3"];
    case "equipment": return EQUIPMENT_OPTIONS.map((e) => e.photo);
    case "days": return a.goal ? [GOAL_PHOTO[a.goal]] : [];
    case "split": return [...new Set(Object.values(PART_PHOTO))];
    case "diet": return dietOptions(o.teen).map((d) => d.photo);
    case "avoid": return AVOID_TILES.map((t) => t.photo);
    case "rhythm": return Object.values(dietPlates(a.diet));
    default: return [];
  }
}

/** The member's local date, yyyy-mm-dd. */
export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

/* --------------------------------- funnel --------------------------------- */

export type SetupEntry = "signup" | "page";
export type SetupFunnelEvent = "plan_setup_step_viewed" | "plan_setup_skipped" | "plan_setup_finished";
/** Only where they are and how they came in: never an answer. */
export const setupFunnelProps = (step: SetupStep, entry: SetupEntry): { step: SetupStep; entry: SetupEntry } => ({ step, entry });

/* ---------------------------------- resume ---------------------------------- */

export type SetupSaved = { step: SetupStep; answers: SetupAnswers };
const strings = (v: unknown, max: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, max) : []);
/** A saved setup read back safely: unknown steps or answers fall away, and a save in flight returns to its last question. */
export function parseSetupSaved(raw: unknown, o: SetupOptions): SetupSaved | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { step?: unknown; answers?: Record<string, unknown> };
  if (!isSetupStep(r.step) || !r.answers || typeof r.answers !== "object") return null;
  const x = r.answers;
  const pick = <T extends string>(v: unknown, of: readonly T[]): T | null => (typeof v === "string" && (of as readonly string[]).includes(v) ? (v as T) : null);
  const answers = cleanSetupAnswers({
    want: pick(x["want"], ["work", "meals", "both"] as const),
    goal: pick(x["goal"], GOAL_OPTIONS.map((g) => g.value)),
    experience: pick(x["experience"], ["new", "some", "regular"] as const),
    equipment: strings(x["equipment"], 6).filter((e): e is EquipmentKey => EQUIPMENT_OPTIONS.some((q) => q.value === e)),
    days: Array.isArray(x["days"]) ? [...new Set(x["days"].filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6))].sort((p, q) => p - q) : [],
    split: pick(x["split"], ["full", "ul", "ulf", "ppl", "mix", "pair", "one", "gl"] as const),
    diet: typeof x["diet"] === "string" ? x["diet"] : null,
    avoid: strings(x["avoid"], 15).filter((v) => AVOID_TILES.some((t) => t.value === v) || AVOID_CHIPS.includes(v)),
    dislikes: strings(x["dislikes"], 60),
    rhythm: typeof x["rhythm"] === "string" ? x["rhythm"] : null,
  }, o);
  const questions = setupQuestions(answers, o);
  let step: SetupStep = r.step;
  // Building, Why and the plan itself need the reply from the save, so they reopen on the last question.
  if (step === "building" || step === "why" || step === "payoff") step = questions.at(-1)!;
  if (step !== "handoff" && !questions.includes(step as SetupQuestion)) step = questions[0]!;
  // Never past a question that still needs an answer.
  const open = firstOpenQuestion(answers, o);
  if (open && step !== "handoff" && questions.indexOf(step as SetupQuestion) > questions.indexOf(open)) step = open;
  return { step, answers };
}
