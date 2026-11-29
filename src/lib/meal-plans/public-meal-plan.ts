/** Public (signed-out) view of a shared meal plan: only these fields ever leave the server. */
import { isUnder18 } from "../redesign-profile";
import { firstNameOf } from "../workout-share";
import { dailyAverages, dayEntries, usesNetCarbs } from "./plan-view";
import type { MealKind, MealPlanContent } from "./types";

export type PublicMealRow = { label: string; kind: MealKind | "snack"; time: string | null };

export type PublicMealPlan = {
  slug: string;
  name: string;
  summary: string;
  weeks: number;
  goals: string[];
  primaryDiet: string;
  sortOrder: number;
  avgKcal: number;
  avgProtein: number;
  usesNetCarbs: boolean;
  avgNetCarbs: number | null;
  meals: PublicMealRow[];
  snacks: string[];
  sharerFirstName: string | null;
};

export type SharerRow = { name: string | null; birthday: string | null; app_version: string | null };

export const isMealPlanSlug = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{1,80}$/.test(v);
export const isMemberId = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v);

/** Sharer line only for an adult on the new version; never for under 18 or classic. */
export function sharerName(row: SharerRow | null, today: Date = new Date()): string | null {
  if (!row || row.app_version !== "new" || !row.birthday || isUnder18(row.birthday, today)) return null;
  const first = firstNameOf(row.name);
  return first === "Someone" ? null : first;
}

export function buildPublicMealPlan(plan: MealPlanContent, sharer: string | null): PublicMealPlan {
  const avg = dailyAverages(plan);
  const net = usesNetCarbs(plan);
  const recipes = new Map(plan.recipes.map((r) => [r.slug, r]));
  const rows = dayEntries(plan, 1, 1);
  return {
    slug: plan.slug,
    name: plan.name,
    summary: plan.summary,
    weeks: plan.weeks,
    goals: [...plan.goals],
    primaryDiet: plan.primary_diet,
    sortOrder: plan.sort_order,
    avgKcal: avg.kcal,
    avgProtein: avg.protein,
    usesNetCarbs: net,
    avgNetCarbs: net ? avg.carbs : null,
    meals: rows.filter((e) => !e.slot.startsWith("snack")).map((e) => {
      const r = e.recipe_slug ? recipes.get(e.recipe_slug) : undefined;
      return { label: e.label, kind: r?.meal ?? (e.slot as MealKind), time: r?.time ?? null };
    }),
    snacks: rows.filter((e) => e.slot.startsWith("snack")).map((e) => e.label),
    sharerFirstName: sharer,
  };
}

export const mealPlanShareTitle = (name: string) => `${name} · a Pactara meal plan`;
export const mealPlanShareUrl = (origin: string, slug: string, from: string) => `${origin}/mp/${slug}?from=${from}`;
