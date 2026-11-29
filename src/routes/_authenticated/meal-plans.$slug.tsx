import { createFileRoute, notFound } from "@tanstack/react-router";
import { NewMealPlan, type MealPlanSearch } from "@/components/redesign/NewMealPlan";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";

const int = (v: unknown, max: number) => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= max ? n : undefined; };
const VIEWS = ["overview", "day", "recipe", "groceries"] as const;
const SLOTS = ["breakfast", "lunch", "dinner", "snack1", "snack2"] as const;

export const Route = createFileRoute("/_authenticated/meal-plans/$slug")({
  validateSearch: (s: Record<string, unknown>): MealPlanSearch => ({
    view: VIEWS.includes(s["view"] as never) ? (s["view"] as MealPlanSearch["view"]) : undefined,
    week: int(s["week"], 4),
    day: int(s["day"], 7),
    recipe: typeof s["recipe"] === "string" && s["recipe"].length <= 120 ? s["recipe"] : undefined,
    slot: SLOTS.includes(s["slot"] as never) ? (s["slot"] as MealPlanSearch["slot"]) : undefined,
    from: s["from"] === "plan" ? "plan" : undefined,
  }),
  head: () => ({ meta: [
    { title: "Meal plan · Pactara" },
    { name: "description", content: "Your Pactara meal plan, daily recipes and weekly groceries with personal food swaps." },
    { property: "og:title", content: "Meal plan · Pactara" },
    { property: "og:description", content: "Daily recipes and weekly groceries with personal food swaps in your Pactara meal plan." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "robots", content: "noindex" },
  ] }),
  component: MealPlanRoute,
});

/** Hidden behind meal_plans_enabled (or the ?mealplans=1 preview): otherwise the normal not-found. */
function MealPlanRoute() {
  const { slug } = Route.useParams();
  const search = Route.useSearch();
  const { enabled, ready } = useMealPlansFlag();
  if (ready && !enabled) throw notFound();
  return enabled ? <NewMealPlan slug={slug} search={search} /> : null;
}
