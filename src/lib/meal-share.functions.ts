import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isShortcode } from "@/lib/instagram-import";
import { isShareCode, sharedMealForViewer, type ImportPreview, type PublicSharedMeal } from "@/lib/meal-share";
import type { SaveSharedMealResult, SharedMealStatus } from "@/lib/shared-meals.server";

const codeInput = (i: unknown) => z.object({ code: z.string().refine(isShareCode, "Unknown link") }).parse(i);

/** The link of one of your own meals, made the first time and reused after that. */
export const shareMeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((i: unknown) => z.object({ mealId: z.string().uuid() }).parse(i))
  .handler(async ({ context, data }): Promise<{ code: string }> => {
    const { ensureMealLink } = await import("@/lib/shared-meals.server");
    return ensureMealLink(context, data.mealId);
  });

/** Public: what a meal link shows, signed in or not. A signed-in member under 18 gets no calorie or macro number. */
export const getSharedMeal = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ code: z.string().max(100) }).parse(i))
  .handler(async ({ data }): Promise<PublicSharedMeal | null> => {
    if (!isShareCode(data.code)) return null;
    const { loadSharedMeal, sharedLinkViewer } = await import("@/lib/shared-meals.server");
    const [found, viewer] = await Promise.all([loadSharedMeal(data.code), sharedLinkViewer()]);
    return found ? sharedMealForViewer(found.meal, viewer?.under18 ?? false) : null;
  });

/** Signed in: is it yours, have you saved it, and may you see its numbers? */
export const getSharedMealStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(codeInput)
  .handler(async ({ context, data }): Promise<SharedMealStatus> => {
    const { sharedMealStatus } = await import("@/lib/shared-meals.server");
    return sharedMealStatus(context.userId, data.code);
  });

export const saveSharedMeal = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(codeInput)
  .handler(async ({ context, data }): Promise<SaveSharedMealResult> => {
    const { saveSharedMealServer } = await import("@/lib/shared-meals.server");
    return saveSharedMealServer(context.userId, data.code);
  });

/** Public: the name and one line for a /i/ link preview. Reads the stored import only; it never fetches or reads a reel. */
export const getImportPreview = createServerFn({ method: "GET" })
  .inputValidator((i: unknown) => z.object({ shortcode: z.string().max(100) }).parse(i))
  .handler(async ({ data }): Promise<ImportPreview | null> => {
    if (!isShortcode(data.shortcode)) return null;
    const { loadImportPreview } = await import("@/lib/instagram-import.server");
    const { sharedLinkViewer } = await import("@/lib/shared-meals.server");
    try {
      const viewer = await sharedLinkViewer();
      return (await loadImportPreview(data.shortcode, viewer?.under18 ?? false))?.preview ?? null;
    } catch (e) {
      // The page itself works without a preview.
      console.error("[import-link] preview failed", e instanceof Error ? e.message : e);
      return null;
    }
  });
