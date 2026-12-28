import type { SupabaseClient } from "@supabase/supabase-js";
import type { TodayMealInput } from "./home-today";
import { memberMealContent } from "./quiz/member-meals.server";
import type { MealSlot } from "./meal-plans/types";
import { todayMeal } from "./today-meal";
import { mealTileData, type MealTileData } from "./home-tiles";
import { addDays } from "./meal-plans/plan-view";
import { loadPlanAnswers } from "./plan-answers.server";

export async function loadTodayMeal(context: { supabase: SupabaseClient; userId: string }, today: string): Promise<TodayMealInput | null> {
  const { supabase, userId } = context;
  const mine = await supabase.from("member_meal_plans").select("plan_slug, started_on, updated_at").eq("user_id", userId).maybeSingle();
  if (mine.error) throw new Error("Could not load your meal plan");
  if (!mine.data) return null;
  const slug = mine.data.plan_slug as string;
  const content = await memberMealContent(supabase, userId, mine.data);
  if (!content) return null;
  const [row, eaten] = await Promise.all([
    supabase.from("meal_plans").select("cover_url").eq("slug", slug).maybeSingle(),
    supabase.from("meal_plan_eaten").select("slot").eq("user_id", userId).eq("plan_slug", slug).eq("eaten_on", today),
  ]);
  if (eaten.error) throw new Error("Could not load today's meals");
  return todayMeal(content, (row.data?.cover_url as string | null | undefined) ?? null, mine.data.started_on as string, today,
    (eaten.data ?? []).map((r) => r.slot as MealSlot));
}

/** Home's meal tile: today's meals of the member's plan, which are eaten, and tomorrow's first. Under 18 gets no numbers. */
export async function loadMealTile(context: { supabase: SupabaseClient; userId: string }, today: string): Promise<MealTileData | null> {
  const { supabase, userId } = context;
  const mine = await supabase.from("member_meal_plans").select("plan_slug, started_on, updated_at").eq("user_id", userId).maybeSingle();
  if (mine.error) throw new Error("Could not load your meal plan");
  if (!mine.data) return null;
  const slug = mine.data.plan_slug as string;
  const content = await memberMealContent(supabase, userId, mine.data);
  if (!content) return null;
  const [{ teen }, eaten] = await Promise.all([
    loadPlanAnswers(context),
    supabase.from("meal_plan_eaten").select("slot").eq("user_id", userId).eq("plan_slug", slug).eq("eaten_on", today),
  ]);
  if (eaten.error) throw new Error("Could not load today's meals");
  return mealTileData(content, mine.data.started_on as string, today, addDays(today, 1), (eaten.data ?? []).map((r) => r.slot as MealSlot), !teen);
}
