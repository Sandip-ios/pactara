import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { ALLERGIES, FOODS, MEAL_DIETS, MEAL_RHYTHMS, NONE, RESTRICTIONS } from "./meal-quiz";
import { loadPlanSetupStart, loadTrainingSplit, savePlanSetupFor } from "./plan-setup.server";
import { SPLIT_KEYS } from "./training-split";

const oneOf = <T extends string>(values: readonly T[]) => z.string().refine((v): v is T => (values as readonly string[]).includes(v));
const setupSchema = z
  .object({
    want: z.enum(["work", "meals", "both"]),
    goal: z.enum(["muscle", "fat_loss", "glutes", "strength", "beginner", "run", "mobility"]),
    experience: z.enum(["new", "some", "regular"]).optional(),
    equipment: z.array(z.enum(["none", "dumbbells", "band", "kettlebell", "gym", "shoes"])).min(1).max(6).optional(),
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7).optional(),
    split: oneOf(SPLIT_KEYS).optional(),
    diet: oneOf(MEAL_DIETS.map((d) => d.value)).optional(),
    avoid: z.array(oneOf([...ALLERGIES, ...RESTRICTIONS, NONE])).max(15).optional(),
    dislikes: z.array(oneOf(FOODS)).max(60).optional(),
    rhythm: oneOf(MEAL_RHYTHMS.map((r) => r.value)).optional(),
    today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    replacePlan: z.boolean().optional(),
  })
  .strict();

/** Plan setup (new signup): saves the answers, the split or ready-made plan and the meal plan in one call. Safe to retry. */
export const savePlanSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => setupSchema.parse(input))
  .handler(({ context, data }) => savePlanSetupFor(context, data));

/** The caller's training split and its week (Mon..Sun), or null. */
export const getMyTrainingSplit = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).optional().parse(input))
  .handler(({ context, data }) => loadTrainingSplit(context, data?.today));

/** First name, profile photo and the under-18 limits for the setup screens. */
export const getPlanSetupStart = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadPlanSetupStart(context));
