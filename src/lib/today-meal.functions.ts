import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { loadMealTile, loadTodayMeal } from "./today-meal.server";

/** The member's active meal plan for Home's Today card, with today's eaten count. */
export const getTodayMeal = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(({ context, data }) => loadTodayMeal(context, data.today));

/** Home's meal tile for the member's local day. */
export const getMealTile = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ today: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }).parse(d))
  .handler(({ context, data }) => loadMealTile(context, data.today));
