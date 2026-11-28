import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { NewFindMealPlan, type MealQuizSearch } from "@/components/redesign/NewFindMealPlan";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";

const str = (v: unknown) => (typeof v === "string" && v.length <= 600 ? v : undefined);

export const Route = createFileRoute("/_authenticated/find-meal-plan")({
  validateSearch: (s: Record<string, unknown>): MealQuizSearch => {
    const step = Number(s["step"]);
    return {
      step: Number.isInteger(step) && step >= 1 && step <= 6 ? step : undefined,
      goal: str(s["goal"]),
      diet: str(s["diet"]),
      avoid: str(s["avoid"]),
      dislikes: str(s["dislikes"]),
      meals: str(s["meals"]),
      from: s["from"] === "workout" || s["from"] === "meal" ? (s["from"] as string) : undefined,
      trainingGoal: str(s["trainingGoal"]),
      edit: Number(s["edit"]) === 1 ? 1 : undefined,
    };
  },
  head: () => ({ meta: [{ title: "Find your meal plan · Pactara" }, { name: "robots", content: "noindex" }] }),
  component: FindMealPlanRoute,
});

/** Hidden behind meal_plans_enabled: with the flag off this page sends people Home. */
function FindMealPlanRoute() {
  const search = Route.useSearch();
  const { enabled, ready } = useMealPlansFlag();
  const navigate = useNavigate();
  useEffect(() => { if (ready && !enabled) void navigate({ to: "/home", replace: true }); }, [ready, enabled, navigate]);
  return enabled ? <NewFindMealPlan search={search} /> : null;
}
