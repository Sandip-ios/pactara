import type { MealSlot } from "@/lib/meal-plans/types";
import type { SetupWant } from "@/lib/plan-setup";
import type { Experience } from "@/lib/plan-quiz";
import type { SplitKey, SplitPart } from "@/lib/training-split";
import type { MatchSetup } from "@/lib/workout-match";
import type { EquipmentKey, PlanGoal } from "@/lib/workout-plans";

/** What the public quiz sends to have a week picked. Nothing here says who it is. */
export type QuizInput = {
  want: SetupWant;
  goal: PlanGoal;
  /** Random, made once per quiz and kept on the device: the same seed gives the same week. */
  seed: string;
  /** Their local date, yyyy-mm-dd. */
  today: string;
  experience?: Experience | undefined;
  equipment?: EquipmentKey[] | undefined;
  /** Weekdays, 0 = Monday … 6 = Sunday. */
  days?: number[] | undefined;
  diet?: string | undefined;
  avoid?: string[] | undefined;
  dislikes?: string[] | undefined;
  rhythm?: string | undefined;
};

export type QuizExercise = { id: string; name: string; dose: string; image: string; plain: string | null; steps: string[] };
export type QuizExerciseGroup = { label: string | null; items: QuizExercise[] };
export type QuizWorkoutDay = { title: string; count: number; note: string | null; groups: QuizExerciseGroup[] };
/** Everything needed to save exactly this week once there is an account. */
export type QuizWorkoutSave = {
  seed: string;
  startDate: string;
  /** In training order: the first is their first workout from the start date. */
  trainingDays: number[];
} & (
  | { kind: "plan"; planSlug: string; days: { dayNumber: number; exerciseIds: string[] }[] }
  | {
      kind: "split"; split: SplitKey; setup: MatchSetup;
      days: { date: string; weekday: number; part: SplitPart; abs: boolean; calves: boolean; calfSets: number; warmupIds: string[]; exerciseIds: string[] }[];
    }
);
export type QuizWorkouts = { title: string; meta: string; note: string | null; photo: string; days: QuizWorkoutDay[]; save: QuizWorkoutSave };

/** The approved way a day's five entries sit together (meal-pairings.json), by "week-day". */
export type MealSitting = "breakfast" | "lunch" | "dinner";
export type MealPairing = Partial<Record<MealSitting, { slot: MealSlot; role: string }[]>> & {
  /** Two meals only: this recipe of the same plan takes the place of the day's breakfast. */
  breakfastRecipe?: string;
};
export type MealPairings = Record<string, Record<"3-meals" | "2-meals", MealPairing>>;

export type QuizMeal = {
  /** Small label: the slot, or the role in its sitting ("Main", "After"). */
  slot: string;
  name: string;
  time: string | null;
  leftovers: boolean;
  /** Recipe photo name; null for plain fruit, which has no recipe either. */
  photo: string | null;
  emoji: string | null;
  coconut: boolean;
  servings: string | null;
  ingredients: string[];
  steps: string[];
  /** Own and generated "Label check" lines, sent only when they avoid something. */
  labelChecks: string[];
  /** "Contains onion": a food they don't like, on a dish nothing in the plan could replace. */
  contains?: string;
};
/** `items` are positions in the day's meals; the first is the main dish. */
export type QuizSitting = { name: string; count: string; items: number[] };
/** `sittings` is there for 2 and 3 meals a day, not for "3 and snacks". */
export type QuizMealDay = { line: string; meals: QuizMeal[]; sittings?: QuizSitting[] };
/** Everything needed to save exactly this week once there is an account. */
export type QuizMealsSave = {
  mealPlanSlug: string;
  rhythm: string;
  /** Week 1 as shown, by day and slot, with the swaps in it. `recipe` is null for the plan's plain fruit. */
  week: { day: number; slot: MealSlot; recipe: string | null; leftovers: boolean }[];
  /** The foods the swaps were made for. */
  dislikes: string[];
};
export type QuizMeals = { title: string; meta: string; photo: string | null; days: QuizMealDay[]; save: QuizMealsSave };

/** Raised when the shape changes, so a week kept on the device from before is built again. 2: meals grouped by sitting. 3: disliked foods swapped out. 4: recipes say Day 1 to Day 7. */
export const QUIZ_WEEK_VERSION = 4;
export type QuizWeek = { v: typeof QUIZ_WEEK_VERSION; workouts: QuizWorkouts | null; meals: QuizMeals | null };

/** What the "Your plan is saved" page shows. */
export type SavedCards = {
  workout: { name: string; photo: string } | null;
  /** `when`: "breakfast", "lunch". */
  meal: { when: string; name: string; photo: string | null } | null;
};
export type QuizSaveResult =
  | { status: "saved"; ageNote: boolean; newAccount: boolean; cards: SavedCards }
  /** An existing member is on these plans; nothing was saved. */
  | { status: "conflict"; names: string[] }
  /** An account whose birthday never arrived; nothing was saved. */
  | { status: "birthday" };
