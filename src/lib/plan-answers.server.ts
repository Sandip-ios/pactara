import type { SupabaseClient } from "@supabase/supabase-js";
import { canSeeNutrition } from "./meals";
import { EMPTY_PLAN_ANSWERS, teenSafe, teenViolation, type MealPlan, type PlanAnswersRow } from "./meal-quiz";

type Context = { supabase: SupabaseClient; userId: string };

async function teenFor(context: Context): Promise<boolean> {
  const { data, error } = await context.supabase.rpc("get_my_app_prefs");
  if (error) throw new Error("Could not load your settings");
  const pref = (Array.isArray(data) ? data[0] : data) as { birthday?: string | null } | null;
  return !canSeeNutrition(pref?.birthday ?? null);
}

function pick(row: Record<string, unknown> | null | undefined): PlanAnswersRow {
  const out = { ...EMPTY_PLAN_ANSWERS };
  if (!row) return out;
  for (const k of Object.keys(out) as (keyof PlanAnswersRow)[]) (out as Record<string, unknown>)[k] = row[k] ?? null;
  return out;
}

/** The caller's own answers, read under owner-only RLS. */
export async function loadPlanAnswers(context: Context): Promise<{ answers: PlanAnswersRow; teen: boolean }> {
  const [teen, res] = await Promise.all([teenFor(context), context.supabase.rpc("get_my_plan_answers")]);
  if (res.error) throw new Error("Could not load your answers");
  const row = (Array.isArray(res.data) ? res.data[0] : res.data) as Record<string, unknown> | null;
  return { answers: teenSafe(pick(row), teen), teen };
}

/** Upsert only the given fields. Under-18 limits are refused here and again by the database trigger. */
export async function savePlanAnswers(context: Context, patch: Partial<PlanAnswersRow>): Promise<{ answers: PlanAnswersRow; teen: boolean }> {
  const teen = await teenFor(context);
  if (teenViolation(patch, teen)) throw new Error("That answer isn't available for your account");
  const { error } = await context.supabase.from("plan_answers").upsert({ user_id: context.userId, ...patch }, { onConflict: "user_id" });
  if (error) throw new Error("Could not save your answers");
  return loadPlanAnswers(context);
}

/** Published meal plans (catalog starts empty). */
export async function loadMealPlans(context: Context): Promise<MealPlan[]> {
  const { data, error } = await context.supabase.from("meal_plans").select("*").eq("published", true).order("sort_order");
  if (error) throw new Error("Could not load meal plans");
  return (data ?? []).map((r) => ({
    slug: r.slug, name: r.name, coverUrl: r.cover_url, weeks: r.weeks, daysPerWeek: r.days_per_week,
    goals: r.goals, diets: r.diets, primaryDiet: r.primary_diet, freeFrom: r.free_from,
    freeFromWithSwaps: r.free_from_with_swaps?.length ? r.free_from_with_swaps : r.free_from,
    ingredients: r.ingredients, rhythms: r.rhythms, tags: r.tags, sortOrder: r.sort_order,
  }));
}
