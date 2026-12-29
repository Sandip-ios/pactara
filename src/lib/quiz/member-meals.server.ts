import type { SupabaseClient } from "@supabase/supabase-js";
import { getMealPlanContent } from "@/lib/meal-plans/content.server";
import { weekdayOf } from "@/lib/meal-plans/plan-view";
import { withPlanDayWords } from "@/lib/meal-plans/recipe-weekdays";
import type { MealPlanContent } from "@/lib/meal-plans/types";
import { mealAnswersMatch, savedMealPlan, type StoredMeals } from "./saved-plan";

/** A member_meal_plans row. */
export type MemberMealRow = { plan_slug: string; started_on: string; updated_at?: string | null } | null | undefined;

/** The meals saved from the quiz behind this row. `updated_at` is written only when a plan is started, so any later start ends the link. */
async function savedMeals(db: SupabaseClient, userId: string, mine: MemberMealRow): Promise<StoredMeals | null> {
  if (!mine?.updated_at) return null;
  const { data, error } = await db.from("quiz_plans").select("meals, started_on").eq("user_id", userId).eq("started_at", mine.updated_at).maybeSingle();
  if (error) throw new Error("Could not load your meal plan");
  const meals = (data?.meals ?? null) as unknown as StoredMeals | null;
  return meals && meals.slug === mine.plan_slug && data?.started_on === mine.started_on ? meals : null;
}

/** The member's own meal plan as they should see it: the catalog's, or the one they saved on the public quiz. Every screen of their own plan reads it here. */
export async function memberMealContent(db: SupabaseClient, userId: string, mine: MemberMealRow): Promise<MealPlanContent | null> {
  const content = mine ? getMealPlanContent(mine.plan_slug) : null;
  if (!mine || !content) return null;
  const meals = await savedMeals(db, userId, mine);
  const plan = meals ? savedMealPlan(content, meals, mine.started_on) : content;
  return withPlanDayWords(plan, weekdayOf(mine.started_on));
}

/** True unless this plan came from the quiz and the member has since answered differently. */
export async function sameMealAnswers(db: SupabaseClient, userId: string, mine: MemberMealRow, answers: Parameters<typeof mealAnswersMatch>[1]): Promise<boolean> {
  const meals = await savedMeals(db, userId, mine);
  return !meals || mealAnswersMatch(meals, answers);
}
