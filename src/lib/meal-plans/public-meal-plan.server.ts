// Server-only: reads the catalog and the meal plan switch for signed-out share pages and previews.
import { MEAL_FLAG_KEY } from "../meal-flag";
import { getMealPlanContent } from "./content.server";
import { buildPublicMealPlan, isMealPlanSlug, isMemberId, sharerName, type PublicMealPlan, type SharerRow } from "./public-meal-plan";
import type { MealPlanContent } from "./types";

async function admin() {
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

async function mealPlansOn(): Promise<boolean> {
  const { data } = await (await admin()).from("app_flags").select("enabled").eq("key", MEAL_FLAG_KEY).maybeSingle();
  return data?.enabled === true;
}

/** The plan when meal plans are switched on and the slug exists; otherwise null (unavailable). */
export async function findSharedMealPlan(slug: string): Promise<MealPlanContent | null> {
  if (!isMealPlanSlug(slug)) return null;
  const plan = getMealPlanContent(slug);
  if (!plan) return null;
  return (await mealPlansOn()) ? plan : null;
}

export async function loadPublicMealPlan(slug: string, from: string | null): Promise<PublicMealPlan | null> {
  const plan = await findSharedMealPlan(slug);
  if (!plan) return null;
  let sharer: string | null = null;
  if (isMemberId(from)) {
    const { data } = await (await admin()).from("profiles").select("name, birthday, app_version").eq("id", from).maybeSingle();
    sharer = sharerName((data as SharerRow | null) ?? null);
  }
  return buildPublicMealPlan(plan, sharer);
}
