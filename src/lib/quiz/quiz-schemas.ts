import { z } from "zod";
import { AVOID_CHIPS, AVOID_TILES } from "@/lib/plan-setup-flow";
import { FOODS } from "@/lib/meal-quiz";

/** A real yyyy-mm-dd. */
const localDate = z.string().regex(/^20\d{2}-\d{2}-\d{2}$/).refine((s) => { const t = Date.parse(`${s}T12:00:00Z`); return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === s; });
const avoidValues = [...AVOID_TILES.map((t) => t.value), ...AVOID_CHIPS];

/** Only the answers this quiz offers: no Keto and no eating window. */
export const quizInputSchema = z.object({
  want: z.enum(["work", "meals", "both"]),
  goal: z.enum(["muscle", "fat_loss", "glutes", "strength", "beginner", "mobility", "run"]),
  seed: z.string().regex(/^[a-z0-9-]{8,64}$/i),
  today: localDate,
  experience: z.enum(["new", "some", "regular"]).optional(),
  equipment: z.array(z.enum(["none", "dumbbells", "band", "kettlebell", "gym"])).min(1).max(5).optional(),
  days: z.array(z.number().int().min(0).max(6)).min(1).max(7).refine((d) => new Set(d).size === d.length).optional(),
  diet: z.enum(["classic", "flexitarian", "low-carb", "paleo", "pescatarian", "vegetarian", "vegan"]).optional(),
  avoid: z.array(z.string().refine((v) => avoidValues.includes(v))).max(avoidValues.length).optional(),
  dislikes: z.array(z.string().refine((v) => FOODS.includes(v))).max(FOODS.length).optional(),
  rhythm: z.enum(["3-meals", "3-meals-snacks", "2-meals"]).optional(),
}).strict()
  .refine((i) => i.want === "meals" || (!!i.experience && !!i.equipment && !!i.days), { message: "Training answers are missing" })
  .refine((i) => i.want === "work" || (!!i.diet && !!i.avoid && !!i.dislikes && !!i.rhythm), { message: "Meal answers are missing" });

export const emailSchema = z.string().trim().toLowerCase().max(254).email();
export const waitlistSchema = z.object({
  email: emailSchema,
  source: z.string().trim().max(100).optional(),
  /** A field people never see. Only bots fill it in. */
  website: z.string().max(500).optional(),
}).strict();
