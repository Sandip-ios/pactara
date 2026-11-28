/** Plan preferences rows (pure): labels, "Not set" values and which quiz step each row edits. */
import { EQUIPMENT_OPTIONS, EXPERIENCE_OPTIONS, QUIZ_GOALS } from "@/lib/plan-quiz";
import { MEAL_DIETS, MEAL_GOALS, MEAL_RHYTHMS, joinAvoid, type PlanAnswersRow } from "@/lib/meal-quiz";

export const NOT_SET = "Not set";
type WorkoutSearch = { goal?: string; exp?: string; gear?: string; days?: number };
export type PrefTarget = { quiz: "workout"; step: number; search: WorkoutSearch } | { quiz: "meal"; step: number };
export type PrefRow = { title: string; value: string; target: PrefTarget };

export function preferenceGroups(a: PlanAnswersRow): { label: string; rows: PrefRow[] }[] {
  const search: WorkoutSearch = {
    goal: a.workout_goal ?? undefined,
    exp: a.experience ?? undefined,
    gear: a.equipment?.join(",") || undefined,
    days: a.days ?? undefined,
  };
  const w = (step: number): PrefTarget => ({ quiz: "workout", step, search });
  const m = (step: number): PrefTarget => ({ quiz: "meal", step });
  const workoutGoal = QUIZ_GOALS.find((g) => g.goal === a.workout_goal)?.label;
  const mealGoal = MEAL_GOALS.find((g) => g.value === a.meal_goal)?.label;
  const avoid = joinAvoid(a);
  return [
    // One shared goal row: the workout goal when set, else the meal goal.
    { label: "GOAL", rows: [{ title: "Goal", value: workoutGoal ?? mealGoal ?? NOT_SET, target: workoutGoal || !mealGoal ? w(1) : m(1) }] },
    {
      label: "TRAINING",
      rows: [
        { title: "Experience", value: EXPERIENCE_OPTIONS.find((o) => o.value === a.experience)?.label ?? NOT_SET, target: w(2) },
        { title: "Equipment", value: a.equipment?.length ? a.equipment.map((g) => EQUIPMENT_OPTIONS.find((o) => o.value === g)?.label ?? g).join(", ") : NOT_SET, target: w(3) },
        { title: "Days a week", value: a.days ? String(a.days) : NOT_SET, target: w(4) },
      ],
    },
    {
      label: "EATING",
      rows: [
        { title: "How you eat", value: MEAL_DIETS.find((o) => o.value === a.diet)?.label ?? NOT_SET, target: m(2) },
        { title: "Allergies & restrictions", value: avoid ? avoid.join(", ") : NOT_SET, target: m(3) },
        { title: "Dislikes", value: a.dislikes == null ? NOT_SET : a.dislikes.length ? a.dislikes.join(", ") : "None", target: m(4) },
        { title: "Meals", value: MEAL_RHYTHMS.find((o) => o.value === a.meal_rhythm)?.label ?? NOT_SET, target: m(5) },
      ],
    },
  ];
}
