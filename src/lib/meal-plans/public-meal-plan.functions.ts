import { createServerFn } from "@tanstack/react-start";
import { loadPublicMealPlan } from "./public-meal-plan.server";

/** Signed-out share page data: public fields only, null when unavailable. */
export const getPublicMealPlan = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string; from?: string | null }) => ({
    slug: String(d?.slug ?? "").slice(0, 80),
    from: typeof d?.from === "string" ? d.from.slice(0, 36) : null,
  }))
  .handler(({ data }) => loadPublicMealPlan(data.slug, data.from));
