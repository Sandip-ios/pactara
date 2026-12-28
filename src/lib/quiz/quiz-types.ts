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

export type QuizMeal = {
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
};
export type QuizMealDay = { line: string; meals: QuizMeal[] };
export type QuizMeals = { title: string; meta: string; photo: string | null; days: QuizMealDay[]; save: { mealPlanSlug: string } };

export type QuizWeek = { v: 1; workouts: QuizWorkouts | null; meals: QuizMeals | null };
