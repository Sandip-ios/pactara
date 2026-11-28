import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { NewPlanPreferences } from "@/components/redesign/NewPlanPreferences";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";

export const Route = createFileRoute("/_authenticated/profile_/preferences")({
  head: () => ({ meta: [{ title: "Plan preferences · Pactara" }, { name: "robots", content: "noindex" }] }),
  component: PreferencesRoute,
});

/** Hidden behind meal_plans_enabled: with the flag off this page sends people Home. */
function PreferencesRoute() {
  const { enabled, ready } = useMealPlansFlag();
  const navigate = useNavigate();
  useEffect(() => { if (ready && !enabled) void navigate({ to: "/home", replace: true }); }, [ready, enabled, navigate]);
  return enabled ? <NewPlanPreferences /> : null;
}
