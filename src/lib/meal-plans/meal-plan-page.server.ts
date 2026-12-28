import type { SupabaseClient } from "@supabase/supabase-js";
import { loadPlanAnswers } from "../plan-answers.server";
import { getMealPlanContent } from "./content.server";
import { memberMealContent } from "../quiz/member-meals.server";
import { planForViewer } from "./plan-view";
import type { MealPlanContent, MealSlot } from "./types";

type Context = { supabase: SupabaseClient; userId: string };

export type MealPlanPage = {
  plan: MealPlanContent;
  /** From canSeeNutrition: false for under-18 viewers. */
  canSeeNutrition: boolean;
  allergies: string[];
  dislikes: string[];
  /** Set only when the member's current meal plan is this one. */
  startedOn: string | null;
  /** Actual Start tap timestamp; separate from the Monday schedule anchor. */
  startedAt: string | null;
  /** The member's current meal plan when it is a different one (name only, never its content). */
  otherActive: { slug: string; name: string; weeks: number; startedOn: string } | null;
};

export async function loadMealPlanPage(context: Context, slug: string): Promise<MealPlanPage | null> {
  const catalog = getMealPlanContent(slug);
  if (!catalog) return null;
  const [{ answers, teen }, mine] = await Promise.all([
    loadPlanAnswers(context),
    context.supabase.from("member_meal_plans").select("plan_slug, started_on, updated_at").eq("user_id", context.userId).maybeSingle(),
  ]);
  if (mine.error) throw new Error("Could not load your meal plan");
  // Their own plan can carry the dishes they saw on the public quiz.
  const plan = (mine.data?.plan_slug === slug ? await memberMealContent(context.supabase, context.userId, mine.data) : null) ?? catalog;
  const otherSlug = mine.data && mine.data.plan_slug !== slug ? (mine.data.plan_slug as string) : null;
  const other = otherSlug ? getMealPlanContent(otherSlug) : null;
  return {
    plan: planForViewer(plan, !teen),
    canSeeNutrition: !teen,
    allergies: answers.allergies ?? [],
    dislikes: answers.dislikes ?? [],
    startedOn: mine.data?.plan_slug === slug ? (mine.data.started_on as string) : null,
    startedAt: mine.data?.plan_slug === slug ? (mine.data.updated_at as string) : null,
    otherActive: other && otherSlug ? { slug: otherSlug, name: other.name, weeks: other.weeks, startedOn: mine.data!.started_on as string } : null,
  };
}

export async function startMealPlan(context: Context, slug: string, startedOn: string): Promise<{ startedOn: string; startedAt: string }> {
  if (!getMealPlanContent(slug)) throw new Error("Meal plan not found");
  // This is the only application writer of updated_at; eating ticks use a separate table.
  const startedAt = new Date().toISOString();
  const { error } = await context.supabase.from("member_meal_plans")
    .upsert({ user_id: context.userId, plan_slug: slug, started_on: startedOn, updated_at: startedAt }, { onConflict: "user_id" });
  if (error) throw new Error("Could not start the plan");
  return { startedOn, startedAt };
}

/** Ends the caller's current meal plan only when it is this slug; eaten ticks stay as history. */
export async function endMealPlan(context: Context, slug: string): Promise<{ ok: true }> {
  const { error } = await context.supabase.from("member_meal_plans")
    .delete().eq("user_id", context.userId).eq("plan_slug", slug);
  if (error) throw new Error("Could not end the plan");
  return { ok: true };
}

export async function loadEaten(context: Context, slug: string, from: string, to: string): Promise<{ eaten_on: string; slot: MealSlot }[]> {
  const { data, error } = await context.supabase.from("meal_plan_eaten").select("eaten_on, slot")
    .eq("user_id", context.userId).eq("plan_slug", slug).gte("eaten_on", from).lte("eaten_on", to);
  if (error) throw new Error("Could not load your meals");
  return (data ?? []) as { eaten_on: string; slot: MealSlot }[];
}

/** A personal tick only: no check-ins, posts, streaks or notifications. */
export async function setEaten(context: Context, slug: string, eatenOn: string, slot: MealSlot, eaten: boolean): Promise<{ ok: true }> {
  const q = context.supabase.from("meal_plan_eaten");
  const { error } = eaten
    ? await q.upsert({ user_id: context.userId, plan_slug: slug, eaten_on: eatenOn, slot }, { onConflict: "user_id,plan_slug,eaten_on,slot", ignoreDuplicates: true })
    : await q.delete().eq("user_id", context.userId).eq("plan_slug", slug).eq("eaten_on", eatenOn).eq("slot", slot);
  if (error) throw new Error("Could not save that");
  return { ok: true };
}
