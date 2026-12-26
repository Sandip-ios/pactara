import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { packMeals } from "./explore-meals";
import {
  loadExploreMeals,
  loadExplorePlanPhotos,
  loadExploreRecipe,
  setRecipeSaved,
} from "./explore.server";

const slug = z
  .string()
  .min(1)
  .max(120)
  .regex(/^[a-z0-9-]+$/);

/** The wall's meals, already filtered for the caller on the server, as one short piece of text (packMeals). */
export const getExploreMeals = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const result = await loadExploreMeals(context);
    return result.ok
      ? { ok: true as const, teen: result.teen, packed: packMeals(result.meals) }
      : { ok: false as const };
  });

/** Four cleared meal photos per meal plan, for the plan tiles. */
export const getExplorePlanPhotos = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(({ context }) => loadExplorePlanPhotos(context));

export const getExploreRecipe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug }).parse(d))
  .handler(({ context, data }) => loadExploreRecipe(context, data.slug));

export const saveExploreRecipe = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug, save: z.boolean() }).parse(d))
  .handler(({ context, data }) => setRecipeSaved(context, data.slug, data.save));
