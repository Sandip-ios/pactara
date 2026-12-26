/**
 * More like this: what counts as similar, and the row of choices above the swiper. Pure, and
 * built only from what the wall already holds, so an under-18 list (no numbers) cannot leak any.
 */
import { HIGH_PROTEIN_G, MEAL_CODE_LABEL, type WallMeal } from "./explore-meals";
import {
  CHIPS,
  chipsLabel,
  equipmentLabel,
  exerciseMatches,
  mealMatches,
  muscleLabel,
  noGymNeeded,
  planMatches,
  type DailyFocus,
  type WallDaily,
  type WallExercise,
  type WallWorkout,
} from "./explore-wall";
import type { WallPlan } from "./explore-plans";

export const MAX_SIMILAR = 30;

const FLAGS = ["v", "V", "c"];
const words = (name: string) =>
  new Set(
    name
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .split(/[^a-z]+/)
      .filter((w) => w.length > 2 && !["with", "and", "the"].includes(w))
      .map((w) => w.replace(/(es|s)$/, "")),
  );
/** Two names that are nearly the same dish ("Chicken burrito bowl" / "Chicken burrito bowls with rice"). */
export function nearCopies(a: string, b: string): boolean {
  const x = words(a),
    y = words(b);
  if (!x.size || !y.size) return false;
  let same = 0;
  for (const w of x) if (y.has(w)) same += 1;
  return same / Math.min(x.size, y.size) >= 0.75;
}

/** Same main ingredient first, then same meal type, then shared diet and close protein. */
export function mealSimilarity(a: WallMeal, b: WallMeal): number {
  let score = 0;
  if (a.i && a.i === b.i) score += 100;
  if (a.t === b.t) score += 40;
  for (const f of FLAGS) if (a.f.includes(f) && b.f.includes(f)) score += 8;
  if (a.p != null && b.p != null) score += Math.max(0, 10 - Math.abs(a.p - b.p) / 3);
  return score;
}

const FAMILY: Record<string, string> = {
  chest: "push",
  shoulders: "push",
  triceps: "push",
  back: "pull",
  biceps: "pull",
  traps: "pull",
  forearms: "pull",
  glutes: "legs",
  quads: "legs",
  hamstrings: "legs",
  calves: "legs",
  abs: "core",
};
/** Shared main muscle first, then the same muscle family, then the same equipment. */
export function exerciseSimilarity(a: WallExercise, b: WallExercise): number {
  let score = 0;
  if (a.muscles[0] && a.muscles[0] === b.muscles[0]) score += 100;
  else if (a.muscles.some((m) => b.muscles.includes(m))) score += 70;
  const fa = new Set(a.muscles.map((m) => FAMILY[m]));
  if (b.muscles.some((m) => fa.has(FAMILY[m]))) score += 30;
  if (a.equipment === b.equipment) score += 10;
  return score;
}

/** The tapped one first, then the rest best first (ties keep the wall's order), near copies never back to back. */
function ranked<T>(
  tapped: T,
  others: readonly T[],
  score: (x: T) => number,
  name: (x: T) => string,
): T[] {
  const sorted = others
    .map((x, i) => ({ x, s: score(x), i }))
    .sort((p, q) => q.s - p.s || p.i - q.i)
    .map((p) => p.x);
  const out = [tapped];
  const pool = sorted.slice(0, MAX_SIMILAR * 3);
  while (pool.length && out.length < MAX_SIMILAR + 1) {
    const last = name(out[out.length - 1]!);
    let pick = pool.findIndex((x) => !nearCopies(last, name(x)));
    if (pick < 0) pick = 0;
    out.push(pool.splice(pick, 1)[0]!);
  }
  return out;
}

export type Choice<T> = { id: string; label: string; items: T[] };

/** Only choices with at least one other result are kept. "Similar" always is. */
const keep = <T>(choices: Choice<T>[]) =>
  choices.filter((c) => c.id === "similar" || c.items.length > 1);

export function mealChoices(
  tapped: WallMeal,
  all: readonly WallMeal[],
  wallChips: readonly string[],
): { choices: Choice<WallMeal>[]; open: string } {
  const others = all.filter((m) => m.s !== tapped.s);
  const list = (test: (m: WallMeal) => boolean) =>
    ranked(
      tapped,
      others.filter(test),
      (m) => mealSimilarity(tapped, m),
      (m) => m.n,
    );
  const choices: Choice<WallMeal>[] = [
    { id: "similar", label: "Similar", items: list((m) => mealSimilarity(tapped, m) >= 40) },
  ];
  const chips = wallChips.filter((id) => CHIPS[id]?.kind === "meal" && mealMatches(tapped, id));
  if (chips.length)
    choices.push({
      id: "wall",
      label: chipsLabel(chips),
      items: list((m) => chips.every((id) => mealMatches(m, id))),
    });
  const single = (id: string, label = CHIPS[id]!.label) => {
    if (chips.length === 1 && chips[0] === id) return;
    if (mealMatches(tapped, id))
      choices.push({ id, label, items: list((m) => mealMatches(m, id)) });
  };
  if (tapped.i)
    choices.push({
      id: "with",
      label: `With ${tapped.i.toLowerCase()}`,
      items: list((m) => m.i === tapped.i),
    });
  if (tapped.p != null && tapped.p >= HIGH_PROTEIN_G) single("protein");
  if (tapped.m <= 15) single("t15");
  else if (tapped.m <= 30) single("t30");
  single(
    ({ b: "breakfast", l: "lunch", d: "dinner", s: "snacks" } as const)[tapped.t],
    MEAL_CODE_LABEL[tapped.t],
  );
  if (tapped.f.includes("V")) single("vegan");
  else if (tapped.f.includes("v")) single("vegetarian");
  single("lowcarb");
  const kept = keep(choices);
  return { choices: kept, open: kept.some((c) => c.id === "wall") ? "wall" : "similar" };
}

export function exerciseChoices(
  tapped: WallExercise,
  all: readonly WallExercise[],
  wallChips: readonly string[],
): { choices: Choice<WallExercise>[]; open: string } {
  const others = all.filter((e) => e.id !== tapped.id);
  const list = (test: (e: WallExercise) => boolean) =>
    ranked(
      tapped,
      others.filter(test),
      (e) => exerciseSimilarity(tapped, e),
      (e) => e.name,
    );
  const choices: Choice<WallExercise>[] = [
    { id: "similar", label: "Similar", items: list((e) => exerciseSimilarity(tapped, e) >= 30) },
  ];
  const chips = wallChips.filter(
    (id) => CHIPS[id]?.kind === "exercise" && exerciseMatches(tapped, id),
  );
  if (chips.length)
    choices.push({
      id: "wall",
      label: chipsLabel(chips),
      items: list((e) => chips.every((id) => exerciseMatches(e, id))),
    });
  for (const m of tapped.muscles.slice(0, 3))
    choices.push({
      id: `muscle:${m}`,
      label: muscleLabel(m),
      items: list((e) => e.muscles.includes(m)),
    });
  const equipment = equipmentLabel(tapped.equipment);
  if (equipment)
    choices.push({
      id: "equipment",
      label: equipment,
      items: list((e) => e.equipment === tapped.equipment),
    });
  if (tapped.level === "beginner")
    choices.push({ id: "beginner", label: "Beginner", items: list((e) => e.level === "beginner") });
  const kept = keep(choices);
  return { choices: kept, open: kept.some((c) => c.id === "wall") ? "wall" : "similar" };
}

/** Same goal first, then the same equipment or diet, then the same place, level and days a week. */
export function planSimilarity(a: WallPlan, b: WallPlan): number {
  let score = 0;
  for (const g of a.goals) if (b.goals.some((x) => x.id === g.id)) score += 100;
  if (a.kind === "meal") return score + (a.diet && a.diet === b.diet ? 50 : 0);
  if (a.equipment === b.equipment) score += 30;
  if (a.place && a.place === b.place) score += 15;
  if (a.level === b.level) score += 10;
  return score + Math.max(0, 9 - 3 * Math.abs((a.days ?? 0) - (b.days ?? 0)));
}

/** Plans swipe within their own kind: workout plans with workout plans, meal plans with meal plans. The member's current plan is never one of the others. */
export function planChoices(
  tapped: WallPlan,
  all: readonly WallPlan[],
  wallChips: readonly string[],
): { choices: Choice<WallPlan>[]; open: string } {
  const others = all.filter((p) => p.kind === tapped.kind && p.slug !== tapped.slug && !p.mine);
  const list = (test: (p: WallPlan) => boolean) =>
    ranked(
      tapped,
      others.filter(test),
      (p) => planSimilarity(tapped, p),
      (p) => p.name,
    );
  const choices: Choice<WallPlan>[] = [{ id: "similar", label: "Similar", items: list(() => true) }];
  const chips = wallChips.filter((id) => CHIPS[id]?.kind === "plan" && planMatches(tapped, id));
  // "Workout plans" alone says nothing here: every plan in this swiper is one.
  if (chips.some((id) => CHIPS[id]?.group !== "ptype"))
    choices.push({
      id: "wall",
      label: chipsLabel(chips),
      items: list((p) => chips.every((id) => planMatches(p, id))),
    });
  for (const g of tapped.goals)
    choices.push({
      id: `goal:${g.id}`,
      label: g.label,
      items: list((p) => p.goals.some((x) => x.id === g.id)),
    });
  if (tapped.kind === "meal") {
    if (tapped.diet)
      choices.push({ id: "diet", label: tapped.diet, items: list((p) => p.diet === tapped.diet) });
  } else {
    if (tapped.equipment)
      choices.push({
        id: "equipment",
        label: tapped.equipment,
        items: list((p) => p.equipment === tapped.equipment),
      });
    if (tapped.days)
      choices.push({
        id: "days",
        label: `${tapped.days} ${tapped.days === 1 ? "day" : "days"} a week`,
        items: list((p) => p.days === tapped.days),
      });
  }
  const kept = keep(choices);
  return { choices: kept, open: kept.some((c) => c.id === "wall") ? "wall" : "similar" };
}

/** Members' workouts: the ones that train the same muscles first. */
export function workoutSimilarity(a: WallWorkout, b: WallWorkout): number {
  let score = 0;
  for (const m of a.muscles) if (b.muscles.includes(m)) score += 40;
  if (a.equipment === b.equipment) score += 10;
  return score + Math.max(0, 6 - Math.abs(a.minutes - b.minutes) / 5);
}
export function workoutChoices(
  tapped: WallWorkout,
  all: readonly WallWorkout[],
): { choices: Choice<WallWorkout>[]; open: string } {
  const others = all.filter((w) => w.code !== tapped.code);
  const list = (test: (w: WallWorkout) => boolean) =>
    ranked(
      tapped,
      others.filter(test),
      (w) => workoutSimilarity(tapped, w),
      (w) => w.name,
    );
  const choices: Choice<WallWorkout>[] = [
    {
      id: "similar",
      label: "Similar",
      items: list((w) => tapped.muscles.some((m) => w.muscles.includes(m))),
    },
  ];
  if (noGymNeeded(tapped)) choices.push({ id: "nogym", label: "No gym needed", items: list(noGymNeeded) });
  if (tapped.minutes <= 30)
    choices.push({ id: "t30", label: "30 min or less", items: list((w) => w.minutes <= 30) });
  return { choices: keep(choices), open: "similar" };
}

/** Changing the choice keeps the item on screen when it is in the new list, otherwise goes back to the tapped one (always first). */
export function indexAfterChoice<T>(
  items: readonly T[],
  current: T | undefined,
  same: (a: T, b: T) => boolean,
): number {
  if (!current) return 0;
  const at = items.findIndex((x) => same(x, current));
  return at < 0 ? 0 : at;
}

const DAILY_GROUPS: { id: string; label: string; focus: DailyFocus[] }[] = [
  { id: "upper", label: "Upper body", focus: ["chest", "back", "shoulders", "biceps", "triceps"] },
  { id: "lower", label: "Legs and core", focus: ["legs", "glutes", "core"] },
  { id: "combined", label: "Combined", focus: ["push", "pull", "full"] },
];
/** Today's workouts: all of them starting with the one tapped, and the ones of its own group. */
export function dailyChoices(
  tapped: WallDaily,
  all: readonly WallDaily[],
): { choices: Choice<WallDaily>[]; open: string } {
  const others = all.filter((d) => d.focus !== tapped.focus);
  const group = DAILY_GROUPS.find((g) => g.focus.includes(tapped.focus));
  const choices: Choice<WallDaily>[] = [
    { id: "all", label: "All today", items: [tapped, ...others] },
  ];
  if (group) {
    const items = [tapped, ...others.filter((d) => group.focus.includes(d.focus))];
    if (items.length > 1) choices.push({ id: group.id, label: group.label, items });
  }
  return { choices, open: "all" };
}
