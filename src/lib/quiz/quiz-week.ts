/**
 * How the public quiz picks a visitor's first week. Pure: the plans, the
 * exercise library and the recipes come in, one week goes out. It uses the
 * app's own matching and split builder; what is stricter here is what a
 * stranger may be shown: nothing they can't do with their equipment, nothing
 * above their level, and only meals that are safe exactly as written.
 */
import { dailyMain, dailyWarmup, dailyWorkoutSeed } from "@/lib/daily-workout";
import { hasCoconut } from "@/lib/explore/recipe-allergens";
import { cleanSteps } from "@/lib/how-to-view";
import { addDays, dayEntries, mealEmoji } from "@/lib/meal-plans/plan-view";
import { quizDayWords, withDayWords } from "@/lib/meal-plans/recipe-weekdays";
import { recipePhotoUrl } from "@/lib/meal-plans/recipe-photos";
import type { MealPlanContent, MealPlanEntry } from "@/lib/meal-plans/types";
import { FOODS, type MealPlan } from "@/lib/meal-quiz";
import { planMetaLine } from "@/lib/plan-share";
import { usableEquipment, type Experience, type QuizPlan } from "@/lib/plan-quiz";
import { isSplitGoal, setupEquipment, setupMatchSetup, setupMealAnswers, setupMealMatch, setupReadyPlan, wantsMeals, wantsWorkouts } from "@/lib/plan-setup";
import { GOAL_PHOTO, SLOT_LABEL } from "@/lib/plan-setup-flow";
import { recommendedSplit, splitLabel, splitWeek, splitWeekday, trainingOrder } from "@/lib/training-split";
import { WARMUP_LABEL, buildSplitWorkout, fitsEquipment, type MatchExercise, type MatchMove } from "@/lib/workout-match";
import type { EquipmentKey, PlanGoal } from "@/lib/workout-plans";
import { builtDose, plainDose, roundsIn } from "./quiz-dose";
import { containsLine, dislikedIn } from "./food-match";
import { swapDisliked, type DishKinds } from "./meal-swaps";
import { quizLabelLines } from "./quiz-labels";
import type { MealPairings, MealSitting, QuizExercise, QuizInput, QuizMeal, QuizMealDay, QuizMeals, QuizSitting, QuizWorkouts } from "./quiz-types";

export type QuizMove = { name: string; dose: string; plain?: string | null | undefined; exercise_id?: string | null | undefined };
export type QuizPlanRow = QuizPlan & {
  name: string; weeks: number; minutes: string;
  days: { dayNumber: number; weekNumber: number | null; title: string; note: string | null; moves: QuizMove[] }[];
};
/** A library exercise with what the page has to show for it. */
export type QuizLibraryExercise = MatchExercise & { hasSteps: boolean };
/** Only exercises with a drawing and instructions may be picked. */
export const canShow = (e: QuizLibraryExercise | undefined): e is QuizLibraryExercise => !!e && e.hasSteps && !!(e.imagePeak ?? e.imageStart);

/* -------------------------------- ready-made ------------------------------- */

const levelKey = (level: string) => level.toLowerCase().replace(/[–—-]/g, " ").replace(/\s+/g, " ").trim();
const LEVEL_RANK: Record<string, number> = { "all levels": 0, "total beginner": 0, beginner: 1, "beginner intermediate": 2, intermediate: 3 };
const MAX_RANK: Record<Experience, number> = { new: 1, some: 2, regular: 3 };
/** An easier plan is fine; a harder one never is. A level nobody has named yet counts as too hard. */
export const notHarder = (level: string, experience: Experience) => (LEVEL_RANK[levelKey(level)] ?? 9) <= MAX_RANK[experience];

/** The first week, in day order. A day that changes from week to week has its own week 1. */
export function firstWeekDays(days: QuizPlanRow["days"]): QuizPlanRow["days"] {
  const byDay = new Map<number, QuizPlanRow["days"][number]>();
  for (const d of days) if (d.weekNumber === 1 || (d.weekNumber === null && !byDay.has(d.dayNumber))) byDay.set(d.dayNumber, d);
  return [...byDay.values()].sort((a, b) => a.dayNumber - b.dayNumber);
}

type WorkoutAnswers = { goal: PlanGoal; experience: Experience; equipment: EquipmentKey[]; days: number[] };
/** Runners count as having shoes, as in the app. */
const gear = (a: WorkoutAnswers): EquipmentKey[] => (a.goal === "run" ? [...a.equipment, "shoes"] : a.equipment);

/**
 * True when this visitor can really do the plan: its goal, its gear, its level
 * and every single exercise of the week. The plan's one gear word is not
 * enough: a "Dumbbells" plan can have band or bench moves in it.
 */
export function planUsable(p: QuizPlanRow, a: WorkoutAnswers, library: ReadonlyMap<string, QuizLibraryExercise>): boolean {
  if (p.goal !== a.goal || !usableEquipment(gear(a)).has(p.equipmentKey) || !notHarder(p.level, a.experience)) return false;
  const own = setupEquipment(a.equipment);
  const week = firstWeekDays(p.days);
  return week.length > 0 && week.every((d) => d.moves.length > 0 && d.moves.every((m) => {
    const e = m.exercise_id ? library.get(m.exercise_id) : undefined;
    return canShow(e) && fitsEquipment(e, own);
  }));
}

/** Said when the plan and the days they picked don't line up. */
export function planDaysNote(picked: number, plan: number): string | null {
  if (plan > picked) return `This plan has ${plan} workouts. Do them in order on the days you train.`;
  if (plan < picked) return `You picked ${picked} days. This plan has ${plan} ${plan === 1 ? "workout" : "workouts"}, so use the ${picked - plan === 1 ? "other" : "others"} for rest or a walk.`;
  return null;
}

const WARM = /warm[\s-]?up/i;
type StepsOf = (id: string) => string[];

function readyWeek(p: QuizPlanRow, a: WorkoutAnswers, seed: string, today: string, library: ReadonlyMap<string, QuizLibraryExercise>, stepsOf: StepsOf): QuizWorkouts {
  const week = firstWeekDays(p.days);
  const item = (m: QuizMove, rounds: number | null): QuizExercise => {
    const e = library.get(m.exercise_id!)!;
    const plain = m.plain?.trim() || null;
    return { id: e.id, name: m.name, dose: plainDose(m.dose, rounds), image: (e.imagePeak ?? e.imageStart)!, plain, steps: plain ? [] : cleanSteps(stepsOf(e.id)) };
  };
  return {
    title: p.name,
    meta: planMetaLine({ weeks: p.weeks, daysPerWeek: week.length, minutes: p.minutes }),
    note: planDaysNote(a.days.length, week.length),
    photo: p.slug === "glutes-at-home" ? "band" : GOAL_PHOTO[a.goal],
    days: week.map((d) => {
      const rounds = roundsIn(d.note);
      const warm = d.moves.filter((m) => WARM.test(m.name));
      const main = d.moves.filter((m) => !WARM.test(m.name));
      return {
        title: d.title, count: main.length, note: null,
        groups: [
          ...(warm.length ? [{ label: WARMUP_LABEL, items: warm.map((m) => item(m, rounds)) }] : []),
          { label: warm.length ? "The workout" : null, items: main.map((m) => item(m, rounds)) },
        ],
      };
    }),
    save: {
      kind: "plan", planSlug: p.slug, seed, startDate: today, trainingDays: trainingOrder(a.days, splitWeekday(today)),
      days: week.map((d) => ({ dayNumber: d.dayNumber, exerciseIds: d.moves.map((m) => m.exercise_id!) })),
    },
  };
}

/* ---------------------------------- built ---------------------------------- */

/** The app's split week for these answers; null when a day can't be built. */
function builtWeek(a: WorkoutAnswers, seed: string, today: string, library: readonly QuizLibraryExercise[], byId: ReadonlyMap<string, QuizLibraryExercise>): { week: QuizWorkouts; ids: string[]; fill: (stepsOf: StepsOf) => void } | null {
  if (!isSplitGoal(a.goal)) return null;
  const start = splitWeekday(today);
  const order = trainingOrder(a.days, start);
  const split = recommendedSplit(order.length, a.goal, a.experience);
  const list = splitWeek(split, order);
  if (!list?.length) return null;
  const setup = setupMatchSetup(a.goal, a.experience, a.equipment, null);
  const minutes = setup.minutes ?? 60;
  const days: QuizWorkouts["days"] = [];
  const saved: Extract<QuizWorkouts["save"], { kind: "split" }>["days"] = [];
  const items: QuizExercise[] = [];
  const item = (m: MatchMove): QuizExercise => {
    const e = byId.get(m.exerciseId)!;
    const out: QuizExercise = { id: e.id, name: m.name, dose: builtDose(m.dose), image: (e.imagePeak ?? e.imageStart)!, plain: null, steps: [] };
    items.push(out);
    return out;
  };
  for (const d of list) {
    // Same seed rule as the app's daily workout, with the quiz's seed in place of a member.
    const date = addDays(today, (d.weekday - start + 7) % 7);
    const built = buildSplitWorkout({ part: d.part, abs: d.abs, calves: d.calves, calfSets: d.calfSets, equipment: setup.equipment, level: setup.level, goal: setup.goal, minutes, library, today: date, seed: dailyWorkoutSeed(seed, date) });
    if (!built) return null;
    const main = dailyMain(built.workout);
    const warm = dailyWarmup(built.workout);
    days.push({
      title: d.part, count: main.length, note: null,
      groups: [...(warm.length ? [{ label: WARMUP_LABEL, items: warm.map(item) }] : []), { label: warm.length ? "The workout" : null, items: main.map(item) }],
    });
    saved.push({ date, weekday: d.weekday, part: d.part, abs: d.abs, calves: d.calves, calfSets: d.calfSets, warmupIds: warm.map((m) => m.exerciseId), exerciseIds: main.map((m) => m.exerciseId) });
  }
  return {
    week: {
      title: splitLabel(split),
      meta: `${order.length} ${order.length === 1 ? "day" : "days"} a week · ${minutes} min`,
      note: null, photo: GOAL_PHOTO[a.goal], days,
      save: { kind: "split", seed, startDate: today, trainingDays: order, split, setup, days: saved },
    },
    ids: [...new Set(items.map((i) => i.id))],
    fill: (stepsOf) => { for (const i of items) i.steps = cleanSteps(stepsOf(i.id)); },
  };
}

/**
 * The best ready-made plan when it truly fits; otherwise the app's split
 * builder for the goals that have one; otherwise the closest ready-made plan
 * they can do. `loadSteps` is asked once, for the exercises on the page.
 */
export async function pickQuizWorkouts(input: QuizInput, plans: readonly QuizPlanRow[], library: readonly QuizLibraryExercise[], loadSteps: (ids: string[]) => Promise<Map<string, string[]>>): Promise<QuizWorkouts | null> {
  if (!wantsWorkouts(input.want) || !input.experience || !input.equipment?.length || !input.days?.length) return null;
  const a: WorkoutAnswers = { goal: input.goal, experience: input.experience, equipment: input.equipment, days: [...new Set(input.days)] };
  const shown = library.filter(canShow);
  const byId = new Map(shown.map((e) => [e.id, e]));
  const ask = { goal: a.goal, experience: a.experience, equipment: a.equipment, days: a.days.length };
  const ready = async (p: QuizPlanRow) => {
    const steps = await loadSteps([...new Set(firstWeekDays(p.days).flatMap((d) => d.moves.filter((m) => !m.plain?.trim()).map((m) => m.exercise_id!)))]);
    return readyWeek(p, a, input.seed, input.today, byId, (id) => steps.get(id) ?? []);
  };

  const best = setupReadyPlan(plans, ask);
  if (best && best.daysPerWeek <= a.days.length && planUsable(best, a, byId)) return ready(best);
  const built = builtWeek(a, input.seed, input.today, shown, byId);
  if (built) {
    const steps = await loadSteps(built.ids);
    built.fill((id) => steps.get(id) ?? []);
    return built.week;
  }
  const closest = setupReadyPlan(plans.filter((p) => planUsable(p, a, byId)), ask);
  return closest ? ready(closest) : null;
}

/* ---------------------------------- meals ---------------------------------- */

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
/** "3 meals, 2 snacks" from the rows that are really there. */
function mealCounts(meals: readonly { slot: string }[], join: string): string {
  const snacks = meals.filter((m) => m.slot === "Snack").length;
  const mains = meals.length - snacks;
  return [...(mains ? [count(mains, "meal")] : []), ...(snacks ? [count(snacks, "snack")] : [])].join(join);
}

const SITTINGS: MealSitting[] = ["breakfast", "lunch", "dinner"];
const isPaired = (rhythm: string): rhythm is "3-meals" | "2-meals" => rhythm === "3-meals" || rhythm === "2-meals";

/**
 * One week of a plan as the quiz serves it: the approved breakfast for two
 * meals, then the dishes they don't like swapped, then each dish's meal and
 * place in the day. The saved plan uses the same function for all its weeks.
 */
export function quizMealEntries(content: MealPlanContent, week: number, o: { rhythm: string; dislikes: readonly string[]; pairings: MealPairings | null; kinds: DishKinds | null }): (MealPlanEntry & { role?: string })[] {
  const recipes = new Map(content.recipes.map((r) => [r.slug, r]));
  const { rhythm } = o;
  const pairingOf = (day: number) => (isPaired(rhythm) ? o.pairings?.[`${week}-${day}`]?.[rhythm] : undefined);
  const days = Array.from({ length: content.days_per_week }, (_, i) => i + 1);
  const asPaired = days.flatMap((day) => {
    const slug = pairingOf(day)?.breakfastRecipe;
    const instead = slug ? recipes.get(slug) : undefined;
    return dayEntries(content, week, day).map((e) => (instead && e.slot === "breakfast" ? { ...e, label: instead.name, recipe_slug: instead.slug, leftovers: false } : e));
  });
  return swapDisliked(content, asPaired, o.dislikes, o.kinds, rhythm === "2-meals").flatMap((e) => {
    const pairing = pairingOf(e.day);
    if (!pairing) return [e];
    const rows = SITTINGS.flatMap((sitting) => (pairing[sitting] ?? []).map((x, i) => ({ ...x, sitting, main: i === 0 })));
    const order = rows.findIndex((x) => x.slot === e.slot);
    return order < 0 ? [] : [{ ...e, sitting: rows[order]!.sitting, order, main: rows[order]!.main, role: rows[order]!.role }];
  });
}

/**
 * Week 1 of the best meal plan that is safe as written; null when none is.
 * Swaps don't count here: the page shows recipes the way they are, so a plan
 * must be free of everything they picked, both in the published list and in
 * the file its recipes come from. No nutrition numbers leave this function.
 * Dishes with a food they don't like are swapped within the plan, or tagged when nothing fits.
 * "2 meals" and "3 meals" group the same dishes by sitting, as in the approved pairings.
 */
export function pickQuizMeals(input: QuizInput, plans: readonly MealPlan[], contentOf: (slug: string) => MealPlanContent | null, pairingsOf: (slug: string) => MealPairings | null, kindsOf: (slug: string) => DishKinds | null, teen = false): QuizMeals | null {
  if (!wantsMeals(input.want) || !input.diet || !input.rhythm) return null;
  const rhythm = input.rhythm;
  const answers = setupMealAnswers({ goal: input.goal, diet: input.diet, avoid: input.avoid ?? [], dislikes: input.dislikes ?? [], rhythm }, teen);
  const avoid = [...answers.allergies, ...answers.restrictions];
  const safe = plans.filter((p) => {
    const c = contentOf(p.slug);
    return !!c && avoid.every((x) => p.freeFrom.includes(x) && c.free_from.includes(x));
  });
  const slug = setupMealMatch([...safe], answers, teen)?.best.plan.slug;
  const content = slug ? contentOf(slug) : null;
  if (!content) return null;

  const recipes = new Map(content.recipes.map((r) => [r.slug, withDayWords(r, quizDayWords)]));
  const dislikes = FOODS.filter((f) => answers.dislikes.includes(f));
  const nuts = answers.allergies.includes("Tree nuts");
  const dish = (slot: string, e: Pick<MealPlanEntry, "label" | "recipe_slug" | "leftovers">): QuizMeal => {
    const r = e.recipe_slug ? recipes.get(e.recipe_slug) : undefined;
    const ownLabelChecks = r && avoid.length ? r.notes.filter((n) => /^label check/i.test(n.label ?? "")).map((n) => n.text) : [];
    const addedLabelChecks = r && avoid.length ? quizLabelLines(r, avoid) : [];
    const coconut = nuts && (r ? r.ingredients.some(hasCoconut) : hasCoconut(e.label));
    const contains = r ? containsLine(dislikedIn(r, dislikes).filter((f) => !(coconut && f === "Coconut"))) : null;
    return {
      slot, name: e.label, time: r?.time ?? null, leftovers: e.leftovers,
      photo: r && recipePhotoUrl(r.slug) ? r.slug : null,
      emoji: r && recipePhotoUrl(r.slug) ? null : mealEmoji(e.label).emoji,
      coconut,
      servings: r && r.servings > 1 ? `${r.servings} servings${r.servings_note ? `, ${r.servings_note}` : ""}` : null,
      ingredients: r ? [...r.ingredients] : [], steps: r ? [...r.steps] : [],
      labelChecks: [...ownLabelChecks, ...addedLabelChecks],
      ...(contains ? { contains } : {}),
    };
  };
  const week = quizMealEntries(content, 1, { rhythm, dislikes, pairings: pairingsOf(content.slug), kinds: kindsOf(content.slug) });
  const days = Array.from({ length: content.days_per_week }, (_, i) => i + 1).map((day): QuizMealDay & { perDay: string } => {
    const entries = week.filter((e) => e.day === day).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    if (!entries.some((e) => e.sitting)) {
      const meals = entries.map((e) => dish(SLOT_LABEL[e.slot], e));
      return { line: mealCounts(meals, ", "), perDay: mealCounts(meals, " and "), meals };
    }
    const meals = entries.map((e) => dish(e.role ?? "", e));
    const sittings = SITTINGS.flatMap((s): QuizSitting[] => {
      const items = entries.flatMap((e, i) => (e.sitting === s ? [i] : []));
      if (!items.length) return [];
      // Plain fruit has no recipe, so then they are "items".
      const word = items.some((k) => !meals[k]!.ingredients.length) ? "item" : "recipe";
      return [{ name: SLOT_LABEL[s], count: count(items.length, word), items }];
    });
    const line = count(sittings.length, "meal");
    return { line, perDay: line, meals, sittings };
  }).filter((d) => d.meals.length > 0);
  if (!days.length) return null;
  const { perDay, meals: first, sittings } = days[0]!;
  const same = days.every((d) => d.perDay === perDay);
  const lunch = sittings ? first[sittings.find((s) => s.name === SLOT_LABEL.lunch)?.items[0] ?? -1] : first.find((m) => m.slot === SLOT_LABEL.lunch);
  return {
    title: content.name,
    meta: `${count(content.weeks, "week")}${same ? ` · ${perDay} a day` : ""}`,
    photo: lunch?.photo ?? first.find((m) => m.photo)?.photo ?? null,
    days: days.map(({ perDay: _, ...d }) => d),
    save: {
      mealPlanSlug: content.slug, rhythm,
      week: week.map((e) => ({ day: e.day, slot: e.slot, recipe: e.recipe_slug, leftovers: e.leftovers })),
      dislikes,
    },
  };
}
