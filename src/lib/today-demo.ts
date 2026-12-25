/**
 * Preview-only sample of Home's Today area (/today-demo): made-up members in
 * every state, drawn with the same pure rules Home uses. Same host rule as the
 * plan setup sample; nothing is read or saved.
 */
import { selectTodayState, type TodayCrewInput, type TodaySelection } from "@/lib/home-today";
import { mealTile, planWorkoutTile, splitWorkoutTile, tilesLayout, type MealTile, type MealTileData, type TilesLayout, type WorkoutTile } from "@/lib/home-tiles";
import type { MealSlot } from "@/lib/meal-plans/types";
import { splitWeekday, trainingOrder, type SavedSplit } from "@/lib/training-split";

export { planSetupDemoAllowed as todayDemoAllowed } from "@/lib/plan-setup-demo";

export const TODAY_DEMO_STATES = [
  { key: "morning", label: "Morning" },
  { key: "progress", label: "In progress" },
  { key: "done", label: "Done" },
  { key: "rest", label: "Rest day" },
  { key: "workouts", label: "Workouts only" },
  { key: "meals", label: "Meals only" },
  { key: "none", label: "No plan" },
  { key: "eaten", label: "All eaten" },
  { key: "teen", label: "Under 18" },
  { key: "plan", label: "Ready-made plan" },
  { key: "nocrew", label: "No crew" },
  { key: "crews", label: "Several crews" },
] as const;
export type TodayDemoState = (typeof TODAY_DEMO_STATES)[number]["key"];
export const isTodayDemoState = (v: unknown): v is TodayDemoState => TODAY_DEMO_STATES.some((s) => s.key === v);
export const parseTodayDemoState = (search: string): TodayDemoState => {
  const v = new URLSearchParams(search).get("state");
  return isTodayDemoState(v) ? v : "morning";
};

const MEALS: MealTileData["meals"] = [
  { slot: "breakfast", label: "Greek yogurt parfait with nut-free granola and berries", recipeSlug: "greek-yogurt-parfait-with-nut-free-granola-and-berries", time: "5 min", kcal: 580, protein: 47 },
  { slot: "lunch", label: "Chicken, rice and roasted veg bowl", recipeSlug: "chicken-rice-and-roasted-veg-bowl", time: "40 min", kcal: 660, protein: 46 },
  { slot: "dinner", label: "Beef bolognese with gluten-free pasta", recipeSlug: "beef-bolognese-with-gluten-free-pasta", time: "30 min", kcal: 820, protein: 58 },
  { slot: "snack1", label: "Cottage cheese with pineapple", recipeSlug: "cottage-cheese-with-pineapple", time: "2 min", kcal: 230, protein: 23 },
  { slot: "snack2", label: "Whey shake with banana", recipeSlug: "whey-shake-with-banana", time: "2 min", kcal: 350, protein: 34 },
];
const ALL_SLOTS: MealSlot[] = MEALS.map((m) => m.slot);

/** Upper Lower, four days, laid out so the sample's today is a training day (or a rest day). */
function demoSplit(today: string, rest: boolean): SavedSplit {
  const wd = splitWeekday(today);
  const offsets = rest ? [1, 2, 4, 5] : [0, 1, 3, 4];
  const days = offsets.map((o) => (wd + o) % 7);
  return { split: "ul", days: trainingOrder(days, rest ? (wd + 1) % 7 : wd), startsOn: today, position: 0, lastDoneOn: null };
}

const crew = (id: string, name: string, over: Partial<TodayCrewInput> = {}): TodayCrewInput => ({ id, name, checkedIn: false, cover: null, checkedInCount: 1, dueCount: 4, isPublic: false, ...over });

export type TodayDemoView = { layout: TilesLayout; workout: WorkoutTile | null; meal: MealTile | null; mealData: MealTileData | null; crews: TodayCrewInput[]; selection: TodaySelection };

/** One made-up member's Today area. `eaten` lets the sample's "Ate it" move on like the real tile. */
export function todayDemoView(state: TodayDemoState, today: string, eaten?: MealSlot[]): TodayDemoView {
  const teen = state === "teen";
  const defaultEaten: MealSlot[] = state === "eaten" ? ALL_SLOTS : state === "progress" ? ["breakfast"] : state === "done" ? ["breakfast", "lunch"] : [];
  const mealData: MealTileData | null = state === "workouts" || state === "none" ? null : {
    slug: "classic-build", name: "Classic Build", week: 1, day: 1, canSeeNutrition: !teen, tomorrow: "Turkey sausage and egg scramble with potatoes", eaten: eaten ?? defaultEaten,
    meals: teen ? MEALS.map(({ kcal: _kcal, protein: _protein, ...m }) => m) : MEALS,
  };

  let workout: WorkoutTile | null = null;
  if (state === "plan") workout = planWorkoutTile({ name: "Your First 5K", title: "Run and Walk", minutes: "25", coverUrl: "/plan-setup/run.webp", status: "not_started", elapsedMinutes: 0 });
  else if (state !== "meals" && state !== "none") {
    const split = demoSplit(today, state === "rest");
    const done = state === "done" || state === "eaten";
    workout = splitWorkoutTile({
      split: done ? { ...split, position: 1, lastDoneOn: today } : split, today, moves: 9, minutes: 60,
      live: state === "progress" ? { elapsedMinutes: 12 } : null, doneMinutes: done ? 58 : null,
    });
  }

  let crews: TodayCrewInput[];
  if (state === "nocrew" || state === "none") crews = [];
  else if (state === "crews") crews = [crew("c1", "FitFam", { checkedIn: true, checkedInCount: 3 }), crew("c2", "Morning Lifters", { checkedInCount: 2, dueCount: 6 }), crew("c3", "5K Starters", { isPublic: true, checkedInCount: 41, dueCount: 0 })];
  else if (state === "rest") crews = [crew("c1", "FitFam", { cover: "rest", checkedInCount: 1, dueCount: 3, restLeft: 1 })];
  else if (state === "done" || state === "eaten") crews = [crew("c1", "FitFam", { checkedIn: true, checkedInCount: 3 })];
  else crews = [crew("c1", "FitFam")];

  const meal = mealData ? mealTile(mealData) : null;
  return { layout: tilesLayout({ workout: !!workout, meal: !!meal }), workout, meal, mealData, crews, selection: selectTodayState({ status: "ready", crews, plan: null }) };
}
