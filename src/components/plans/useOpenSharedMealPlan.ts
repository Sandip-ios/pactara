import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";
import { clearPendingSharedMealPlan, peekPendingSharedMealPlan } from "@/lib/pending-shared-meal-plan";

/**
 * A shared meal plan link: once the member reaches Home, open that plan's page
 * once (never starts it). Waits for the meal plan switch; when meal plans are
 * off for this member, the link is dropped and they stay on Home.
 */
export function useOpenSharedMealPlan() {
  const navigate = useNavigate();
  const { enabled, ready } = useMealPlansFlag();
  useEffect(() => {
    if (!ready) return;
    const slug = peekPendingSharedMealPlan();
    if (!slug) return;
    clearPendingSharedMealPlan();
    if (enabled) void navigate({ to: "/meal-plans/$slug", params: { slug } });
  }, [enabled, ready, navigate]);
}
