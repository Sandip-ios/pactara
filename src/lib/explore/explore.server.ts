// Server-only: reads the meal plan catalog (about 900 KB), which must never reach the app's code.
import type { SupabaseClient } from "@supabase/supabase-js";
import { MEAL_PLAN_CATALOG } from "../meal-plans/content.server";
import { recipeIsDrink } from "../meal-plans/recipe-photos";
import type { MealRecipe } from "../meal-plans/types";
import { recipeForViewer } from "../meal-plans/plan-view";
import { loadPlanAnswers } from "../plan-answers.server";
import type { MealSnapshot, MealType } from "../meals";
import colors from "./recipe-colors.json";
import {
  brandCheckNote,
  dislikedFoodsIn,
  ingredientItem,
  mainIngredient,
  mealAllowed,
  MEAL_CODE,
  recipeMinutes,
  type WallMeal,
} from "./explore-meals";
import { pickPlanPhotos } from "./explore-plans";
import { recipeLabels, type RecipeLabels } from "./recipe-allergens";

type Context = { supabase: SupabaseClient; userId: string };

export type IndexedRecipe = {
  /** The one version used everywhere here: the first plan (by plan order) that has it. Tile, swiper and recipe page all read these numbers. */
  recipe: MealRecipe;
  labels: RecipeLabels;
  /** Foods from the "don't like" list that are in it. */
  foods: string[];
  wall: Required<Pick<WallMeal, "k" | "p">> & Omit<WallMeal, "k" | "p" | "h">;
};

const LOW_CARB_PLANS = new Set(["low-carb-lean", "keto-lean"]);
const GLOW = colors as Record<string, string>;
let INDEX: Map<string, IndexedRecipe> | null = null;

/** Every catalog recipe once, with its labels. Built on first use and kept for the life of the server instance. */
export function exploreIndex(): Map<string, IndexedRecipe> {
  if (INDEX) return INDEX;
  const versions = new Map<string, MealRecipe[]>();
  const lowCarb = new Set<string>();
  for (const plan of [...MEAL_PLAN_CATALOG].sort((a, b) => a.sort_order - b.sort_order)) {
    for (const r of plan.recipes) {
      const list = versions.get(r.slug);
      if (list) list.push(r);
      else versions.set(r.slug, [r]);
      if (LOW_CARB_PLANS.has(plan.slug)) lowCarb.add(r.slug);
    }
  }
  const index = new Map<string, IndexedRecipe>();
  for (const [slug, list] of versions) {
    const recipe = list[0]!;
    // Any plan's version that contains something counts, so one label holds whichever version a member has seen.
    const labels = recipeLabels(list);
    const foods = [...new Set(list.flatMap(dislikedFoodsIn))];
    const flags = `${labels.vegetarian ? "v" : ""}${labels.vegan ? "V" : ""}${lowCarb.has(slug) ? "c" : ""}${recipeIsDrink(recipe.name) ? "g" : ""}`;
    index.set(slug, {
      recipe,
      labels,
      foods,
      wall: {
        s: slug,
        n: recipe.name,
        t: MEAL_CODE[recipe.meal],
        m: recipeMinutes(recipe.time),
        k: recipe.kcal ?? 0,
        p: recipe.protein_g ?? 0,
        i: mainIngredient(recipe),
        f: flags,
        c: GLOW[slug] ?? "c9a46a",
      },
    });
  }
  INDEX = index;
  return index;
}

/** Derived, never stored: the same member and recipe always give the same meal id, so saving twice cannot make two. */
export async function recipeMealId(userId: string, slug: string): Promise<string> {
  const bytes = new Uint8Array(
    await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`explore-recipe:${userId}:${slug}`),
    ),
  ).slice(0, 16);
  bytes[6] = (bytes[6]! & 0x0f) | 0x50;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

type Viewer = { teen: boolean; avoid: string[]; dislikes: string[] };

/** Who is asking. Throws when their answers cannot be read: then no meal may be shown at all. */
async function viewerFor(context: Context): Promise<Viewer> {
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const [{ answers, teen }, version] = await Promise.all([
    loadPlanAnswers(context),
    admin.rpc("is_new_version_user", { _user_id: context.userId }),
  ]);
  if (version.error || !version.data) throw new Error("Not available");
  return {
    teen,
    avoid: [...(answers.allergies ?? []), ...(answers.restrictions ?? [])],
    dislikes: answers.dislikes ?? [],
  };
}

const allowed = (x: IndexedRecipe, v: Viewer) =>
  mealAllowed({ contains: x.labels.contains, foods: x.foods }, v.avoid, v.dislikes);

async function savedSlugs(context: Context, slugs: string[]): Promise<Set<string>> {
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await admin
    .from("meals")
    .select("id")
    .eq("user_id", context.userId)
    .limit(2000);
  if (error) throw new Error("Could not load your meals");
  const mine = new Set((data ?? []).map((r) => r.id as string));
  const out = new Set<string>();
  if (!mine.size) return out;
  const ids = await Promise.all(slugs.map((s) => recipeMealId(context.userId, s)));
  slugs.forEach((s, i) => {
    if (mine.has(ids[i]!)) out.add(s);
  });
  return out;
}

export type ExploreMeals = { ok: true; teen: boolean; meals: WallMeal[] } | { ok: false };

/**
 * The wall's meals for this member: only recipes cleared for everything they avoid and without
 * foods they don't like; under 18 without any number. If their answers cannot be loaded the
 * answer is `ok: false` and nothing else, never an unfiltered list.
 */
export async function loadExploreMeals(context: Context): Promise<ExploreMeals> {
  let viewer: Viewer;
  let saved: Set<string>;
  const index = exploreIndex();
  try {
    viewer = await viewerFor(context);
    saved = await savedSlugs(context, [...index.keys()]);
  } catch {
    return { ok: false };
  }
  const meals: WallMeal[] = [];
  for (const x of index.values()) {
    if (!allowed(x, viewer)) continue;
    const { k, p, ...rest } = x.wall;
    meals.push({
      ...rest,
      ...(viewer.teen ? {} : { k, p }),
      ...(saved.has(x.wall.s) ? { h: 1 as const } : {}),
    });
  }
  return { ok: true, teen: viewer.teen, meals };
}

export type ExplorePlanPhotos = { ok: true; photos: Record<string, string[]> } | { ok: false };

/**
 * The four meal photos on each meal plan's tile, for this member: only meals that passed the
 * same check as the wall (everything they avoid, foods they don't like). `ok: false` when their
 * answers cannot be read, never a guess.
 */
export async function loadExplorePlanPhotos(context: Context): Promise<ExplorePlanPhotos> {
  let viewer: Viewer;
  try {
    viewer = await viewerFor(context);
  } catch {
    return { ok: false };
  }
  const index = exploreIndex();
  const plans = [...MEAL_PLAN_CATALOG].sort((a, b) => a.sort_order - b.sort_order);
  return {
    ok: true,
    photos: pickPlanPhotos(plans, (slug) => {
      const x = index.get(slug);
      return !!x && allowed(x, viewer);
    }),
  };
}

export type ExploreRecipe = { recipe: MealRecipe; canSeeNutrition: boolean; saved: boolean };

/** One recipe by its address. null when it does not exist or this member may not see it (the page says the same for both). */
export async function loadExploreRecipe(
  context: Context,
  slug: string,
): Promise<ExploreRecipe | null> {
  const x = exploreIndex().get(slug);
  const viewer = await viewerFor(context);
  if (!x || !allowed(x, viewer)) return null;
  const saved = await savedSlugs(context, [slug]);
  const recipe = recipeForViewer(x.recipe, !viewer.teen);
  // Decided here with their answers: only members who avoid something get the line.
  const check = brandCheckNote(x.recipe, viewer.avoid.length);
  return {
    recipe: check ? { ...recipe, notes: [...recipe.notes, check] } : recipe,
    canSeeNutrition: !viewer.teen,
    saved: saved.has(slug),
  };
}

const MEAL_TYPE: Record<MealRecipe["meal"], MealType> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snack",
};

/** The catalog recipe as one of the member's own meals: name, meal type, ingredients with amounts, and its numbers (never for under 18). */
export function recipeSnapshot(
  r: MealRecipe,
  teen: boolean,
): { name: string; snapshot: MealSnapshot & { recipeSlug: string } } {
  let name = r.name;
  if (name.length > 60) name = name.slice(0, 60).replace(/\s+\S*$/, "");
  const none = { calories: null, protein: null, carbs: null, fat: null };
  const items = r.ingredients.map(ingredientItem);
  const servings =
    r.servings > 1
      ? `Amounts make ${r.servings} servings.${teen ? "" : " Numbers are for one serving."}`
      : "";
  const totals = teen
    ? null
    : {
        calories: r.kcal ?? null,
        protein: r.protein_g ?? null,
        carbs: r.net_carbs_g ?? r.carbs_g ?? null,
        fat: r.fat_g ?? null,
      };
  return {
    name,
    snapshot: {
      title: name,
      type: MEAL_TYPE[r.meal],
      foods: items.map((item, i) => ({
        key: `legacy-${i}`,
        foodId: `legacy-${i}`,
        name: item.name,
        amount: 1,
        unit: item.amount || "to taste",
        grams: 0,
        note: i === 0 ? servings : "",
        nutrition: none,
      })),
      items: items.map((item) => ({ name: item.name, amount: item.amount })),
      ...(totals ? { totals, override: totals } : { override: null }),
      fromName: "Pactara",
      recipeSlug: r.slug,
    },
  };
}

/** Heart on: adds the recipe to the member's meals (once, however often it is tapped). Heart off: removes that meal. */
export async function setRecipeSaved(
  context: Context,
  slug: string,
  save: boolean,
): Promise<{ saved: boolean }> {
  const x = exploreIndex().get(slug);
  const viewer = await viewerFor(context);
  if (!x || !allowed(x, viewer)) throw new Error("Recipe unavailable");
  const { supabaseAdmin: admin } = await import("@/integrations/supabase/client.server");
  const id = await recipeMealId(context.userId, slug);
  if (!save) {
    const { error } = await admin.from("meals").delete().eq("id", id).eq("user_id", context.userId);
    if (error) throw new Error("Could not remove meal");
    return { saved: false };
  }
  const { name, snapshot } = recipeSnapshot(x.recipe, viewer.teen);
  const { error } = await admin.from("meals").upsert(
    {
      id,
      user_id: context.userId,
      name,
      snapshot: JSON.parse(JSON.stringify(snapshot)),
      source_name: "Pactara",
    },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) throw new Error("Could not save meal");
  return { saved: true };
}
