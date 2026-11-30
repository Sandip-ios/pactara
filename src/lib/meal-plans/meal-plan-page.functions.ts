import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { endMealPlan, loadEaten, loadMealPlanPage, setEaten, startMealPlan } from "./meal-plan-page.server";

const slug = z.string().min(1).max(80).regex(/^[a-z0-9-]+$/);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const slot = z.enum(["breakfast", "lunch", "dinner", "snack1", "snack2"]);

export const getMealPlanPage = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug }).parse(d))
  .handler(({ context, data }) => loadMealPlanPage(context, data.slug));

export const startMyMealPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug, startedOn: date }).parse(d))
  .handler(({ context, data }) => startMealPlan(context, data.slug, data.startedOn));

export const getMealPlanEaten = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug, from: date, to: date }).parse(d))
  .handler(({ context, data }) => loadEaten(context, data.slug, data.from, data.to));

export const setMealEaten = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug, eatenOn: date, slot, eaten: z.boolean() }).parse(d))
  .handler(({ context, data }) => setEaten(context, data.slug, data.eatenOn, data.slot, data.eaten));

export const endMyMealPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug }).parse(d))
  .handler(({ context, data }) => endMealPlan(context, data.slug));
