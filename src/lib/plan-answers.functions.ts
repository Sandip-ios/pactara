import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ALLERGIES, FOODS, MEAL_DIETS, MEAL_GOALS, MEAL_RHYTHMS, RESTRICTIONS } from "./meal-quiz";
import { loadMealPlans, loadPlanAnswers, savePlanAnswers } from "./plan-answers.server";

const oneOf = (values: string[]) => z.string().refine((v) => values.includes(v));
const patchSchema = z
  .object({
    workout_goal: oneOf(["muscle", "fat_loss", "glutes", "strength", "beginner", "run", "mobility"]),
    experience: oneOf(["new", "some", "regular"]),
    equipment: z.array(oneOf(["none", "dumbbells", "band", "kettlebell", "gym", "shoes"])).min(1),
    days: z.number().int().min(3).max(5),
    meal_goal: oneOf(MEAL_GOALS.map((g) => g.value)),
    diet: oneOf(MEAL_DIETS.map((d) => d.value)),
    allergies: z.array(oneOf(ALLERGIES)),
    restrictions: z.array(oneOf(RESTRICTIONS)),
    dislikes: z.array(oneOf(FOODS)).max(60),
    meal_rhythm: oneOf(MEAL_RHYTHMS.map((r) => r.value)),
  })
  .partial()
  .strict();

export const getMyPlanAnswers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadPlanAnswers(context));

export const saveMyPlanAnswers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => patchSchema.parse(i))
  .handler(({ context, data }) => savePlanAnswers(context, data));

export const getMealPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadMealPlans(context));
