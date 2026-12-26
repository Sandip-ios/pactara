/**
 * Discover wall, plans: the small record a plan tile needs (workout plans and meal plans), each
 * workout plan's own photo, the four meal photos of a meal plan, and the order on the Plans tab.
 * Pure. Who may see which plan is decided by the rules Discover already had (the lists passed in).
 */
import type { DiscoverMealPlan } from "../meal-discover";
import { MEAL_DIETS } from "../meal-quiz";
import { EQUIPMENT_LABEL, type EquipmentKey, type Plan } from "../workout-plans";

/**
 * Workout plan -> our own purple photo in public/plan-setup and where its subject sits, left to
 * right in % (the photo is cropped to a square or a tall card). A test fails when a live plan is
 * missing here. Plan pages keep their own covers.
 */
export const PLAN_PHOTO: Record<string, readonly [photo: string, x: number]> = {
  "build-muscle": ["muscle", 84],
  "first-5k": ["run", 88],
  "glute-builder": ["glutes", 72],
  "strength-foundations": ["strong", 84],
  "lose-fat": ["fat", 86],
  "daily-mobility": ["mob", 86],
  "gym-glutes": ["legs", 46],
  "walk-strength": ["move", 84],
  "muscle-3-days": ["chest", 50],
  "kettlebell-burn": ["full", 55],
  "gym-upper-lower": ["upper", 14],
  "home-no-equipment": ["mat", 50],
  "gym-first-steps": ["gym", 88],
  "glutes-at-home": ["band", 50],
  // Not in the approved list: the best fitting photo we have.
  "twenty-minute-burn": ["hero", 50],
  "bodyweight-strength": ["pull", 40],
  // These two share a photo with another plan (our only running and floor photos): a different
  // focus point, and plansApart keeps them away from each other on the wall.
  "five-to-ten-k": ["run", 100],
  "core-strong": ["mat", 30],
};
/** The quiz cards on the Plans tab. */
export const WORKOUT_QUIZ_PHOTO: readonly [string, number] = ["fat", 86];
/** Every plan-setup photo the new Discover uses (the ones that get small versions). */
export const PLAN_PHOTO_NAMES = [
  ...new Set([...Object.values(PLAN_PHOTO).map((p) => p[0]), WORKOUT_QUIZ_PHOTO[0]]),
].sort();

declare const __PLAN_PHOTOS_S_BASE__: string | undefined;
declare const __PLAN_PHOTOS_M_BASE__: string | undefined;
const SMALL =
  typeof __PLAN_PHOTOS_S_BASE__ === "string" ? __PLAN_PHOTOS_S_BASE__ : "/plan-photos-s";
const MEDIUM =
  typeof __PLAN_PHOTOS_M_BASE__ === "string" ? __PLAN_PHOTOS_M_BASE__ : "/plan-photos-m";
/** s: 260px on its short side, small tiles and search rows. m: 520px, big tiles and the swiper. */
export const planPhotoUrl = (name: string, size: "s" | "m") =>
  `${size === "s" ? SMALL : MEDIUM}/${name}.webp`;

export type PlanGoalTag = { id: string; label: string };
const WORKOUT_GOAL: Record<string, PlanGoalTag> = {
  muscle: { id: "muscle", label: "Build muscle" },
  fat_loss: { id: "fat", label: "Lose fat" },
  glutes: { id: "glutes", label: "Build glutes" },
  beginner: { id: "start", label: "Just starting" },
  home: { id: "start", label: "Just starting" },
  strength: { id: "strength", label: "Get stronger" },
  run: { id: "run", label: "Running" },
  mobility: { id: "mobility", label: "Mobility" },
};
const MEAL_GOAL: Record<string, PlanGoalTag> = {
  "lose-fat": { id: "fat", label: "Lose fat" },
  "build-muscle": { id: "muscle", label: "Build muscle" },
  "eat-healthier": { id: "healthy", label: "Eat healthier" },
  "fuel-training": { id: "fuel", label: "Fuel training" },
};
/** Gym, or anything that works at home. Running happens outside, so it is neither. */
const PLACE: Record<EquipmentKey, "gym" | "home" | null> = {
  gym: "gym",
  none: "home",
  band: "home",
  dumbbells: "home",
  kettlebell: "home",
  shoes: null,
};

/** One plan on the wall. */
export type WallPlan = {
  kind: "workout" | "meal";
  slug: string;
  name: string;
  weeks: number;
  goals: PlanGoalTag[];
  place: "gym" | "home" | null;
  /** workout plans */
  days?: number;
  minutes?: string;
  equipment?: string;
  level?: string;
  /** our photo and its focus point; null when the plan has none yet */
  photo?: readonly [string, number] | null;
  /** meal plans */
  diet?: string;
  /** four of its meals this member may see: breakfast, lunch, dinner, dinner */
  photos?: string[];
  /** The quiz's pick: first on the Plans tab, with a "Your match" tag. */
  match?: boolean;
  /** The member's current plan: never on the wall, found with search as "Your plan". */
  mine?: boolean;
};
export const planKey = (p: Pick<WallPlan, "kind" | "slug">) =>
  `${p.kind === "workout" ? "p" : "n"}.${p.slug}`;

export function workoutWallPlan(p: Plan): WallPlan {
  const goal = WORKOUT_GOAL[p.goal];
  return {
    kind: "workout",
    slug: p.slug,
    name: p.name,
    weeks: p.weeks,
    goals: goal ? [goal] : [],
    place: PLACE[p.equipmentKey] ?? null,
    days: p.daysPerWeek,
    minutes: p.minutes,
    equipment: EQUIPMENT_LABEL[p.equipmentKey],
    level: p.level,
    photo: PLAN_PHOTO[p.slug] ?? null,
  };
}
export function mealWallPlan(p: DiscoverMealPlan, photos: readonly string[] | undefined): WallPlan {
  return {
    kind: "meal",
    slug: p.slug,
    name: p.name,
    weeks: p.weeks,
    goals: p.goals.map((g) => MEAL_GOAL[g]).filter((g): g is PlanGoalTag => !!g),
    place: null,
    diet: MEAL_DIETS.find((d) => d.value === p.primaryDiet)?.label ?? "",
    photos: [...(photos ?? [])],
  };
}

export type WallPlansInput = {
  /** Published workout plans in catalog order; null when they are not loaded. */
  workout: readonly Plan[] | null;
  activeWorkout: string | null;
  /** The saved quiz's best workout plan (Discover's own rule decides whether there is one). */
  matchWorkout: string | null;
  /** Meal plans this member may see, in Discover's order; null when off or not loaded. */
  meal: readonly DiscoverMealPlan[] | null;
  activeMeal: string | null;
  matchMeal: string | null;
  /** Four cleared meal photos per meal plan. */
  photos: Readonly<Record<string, readonly string[]>>;
};

/** Every plan the member can reach, current ones included (marked `mine`). */
export function allWallPlans(i: WallPlansInput): WallPlan[] {
  const w = (i.workout ?? []).map((p) => ({
    ...workoutWallPlan(p),
    ...(p.slug === i.activeWorkout
      ? { mine: true }
      : p.slug === i.matchWorkout
        ? { match: true }
        : {}),
  }));
  const m = (i.meal ?? []).map((p) => ({
    ...mealWallPlan(p, i.photos[p.slug]),
    ...(p.slug === i.activeMeal ? { mine: true } : p.slug === i.matchMeal ? { match: true } : {}),
  }));
  return [...w, ...m];
}

/** The wall's order: the quiz matches first, then workout plans and meal plans taking turns. Current plans are left out. */
export function plansInTurn(plans: readonly WallPlan[]): WallPlan[] {
  const shown = plans.filter((p) => !p.mine);
  const out = shown.filter((p) => p.match);
  const w = shown.filter((p) => !p.match && p.kind === "workout");
  const m = shown.filter((p) => !p.match && p.kind === "meal");
  let next: "workout" | "meal" = out.at(-1)?.kind === "workout" ? "meal" : "workout";
  while (w.length || m.length) {
    const from = next === "workout" ? (w.length ? w : m) : m.length ? m : w;
    out.push(from.shift()!);
    next = next === "workout" ? "meal" : "workout";
  }
  return out;
}

/** Plans that share a photo are never within three tiles of each other, when the list allows it. Order otherwise stays. */
export function plansApart(plans: readonly WallPlan[]): WallPlan[] {
  const pool = [...plans];
  const out: WallPlan[] = [];
  while (pool.length) {
    const recent = out.slice(-3).map((p) => p.photo?.[0]);
    const at = pool.findIndex((p) => !p.photo || !recent.includes(p.photo[0]));
    out.push(pool.splice(Math.max(0, at), 1)[0]!);
  }
  return out;
}

/** "8-week plan": the small line under the name on a tile (short enough for a small tile on a narrow phone). */
export const planTileSub = (p: WallPlan) => `${p.weeks}-week plan`;
/** What a screen reader hears after the name. */
export const planSpoken = (p: WallPlan) =>
  `${p.weeks}-week ${p.kind === "meal" ? "meal plan" : "workout plan"}${p.mine ? ", your plan" : p.match ? ", your match" : ""}`;
/** The line under the name in More like this. Each entry is one value that must not break. */
export function planLineParts(p: WallPlan): string[] {
  if (p.kind === "meal") return [`${p.weeks}-week meal plan`, p.diet ?? ""].filter(Boolean);
  return [
    `${p.weeks} weeks`,
    `${p.days} ${p.days === 1 ? "day" : "days"} a week`,
    `${p.minutes} min`,
  ];
}

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
const WANTED = ["breakfast", "lunch", "dinner", "dinner"] as const;

/**
 * Four meal photos for each meal plan: one breakfast, one lunch, two dinners, taken from the
 * plan's own meals. Only meals `cleared` says this member may see are ever used: when one is
 * not, another meal of the same plan takes its place. Always the same four for the same member
 * (nothing random), and a meal is not reused by a later plan while the plan has another one.
 */
export function pickPlanPhotos(
  plans: readonly { slug: string; recipes: readonly { slug: string; meal: string }[] }[],
  cleared: (recipeSlug: string) => boolean,
): Record<string, string[]> {
  const used = new Set<string>();
  const out: Record<string, string[]> = {};
  for (const plan of plans) {
    const ok = plan.recipes.filter((r) => cleared(r.slug));
    const start = hash(plan.slug);
    const picked: string[] = [];
    const take = (pool: readonly { slug: string }[]) => {
      if (!pool.length) return false;
      const turned = pool.map((_, i) => pool[(i + start) % pool.length]!);
      const free = turned.filter((r) => !picked.includes(r.slug));
      const hit = free.find((r) => !used.has(r.slug)) ?? free[0];
      if (!hit) return false;
      picked.push(hit.slug);
      return true;
    };
    for (const kind of WANTED)
      if (!take(ok.filter((r) => r.meal === kind))) take(ok); // none of that kind left: any cleared meal of the plan
    for (const slug of picked) used.add(slug);
    out[plan.slug] = picked;
  }
  return out;
}
