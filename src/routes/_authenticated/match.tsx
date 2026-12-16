import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { MatchFlow, type MatchStep } from "@/components/redesign/match/MatchFlow";
import { useEffect } from "react";
import { WORKOUT_MATCH_INTRO } from "@/lib/feature-intro";
import { useMarkFeatureIntroSeen } from "@/components/redesign/intro/FeatureIntro";
import { isFocusKey, type FocusKey } from "@/lib/workout-match";

type MatchSearch = { step?: MatchStep; focus?: string; edit?: string };
const STEPS: MatchStep[] = ["setup", "focus", "time", "deck"];

export const Route = createFileRoute("/_authenticated/match")({
  validateSearch: (s: Record<string, unknown>): MatchSearch => ({
    ...(STEPS.includes(s["step"] as MatchStep) ? { step: s["step"] as MatchStep } : {}),
    ...(typeof s["focus"] === "string" && s["focus"] ? { focus: s["focus"].slice(0, 60) } : {}),
    ...(s["edit"] === "1" || s["edit"] === 1 ? { edit: "1" } : {}),
  }),
  head: () => ({
    meta: [
      { title: "Workout Match · Pactara" },
      { name: "description", content: "Swipe through complete workouts made for what you're training today." },
      { property: "og:title", content: "Workout Match · Pactara" },
      { property: "og:description", content: "Swipe through complete workouts made for what you're training today." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: MatchRoute,
});

function MatchRoute() {
  const { step, focus, edit } = Route.useSearch();
  const version = useAppVersion();
  const { isLoading } = useAppPrefs();
  const markIntroSeen = useMarkFeatureIntroSeen();
  // Finding Match on your own means its intro sheet never needs to show.
  useEffect(() => {
    if (!isLoading && version === "new") markIntroSeen(WORKOUT_MATCH_INTRO);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, version]);
  if (isLoading) return null;
  // New version only.
  if (version !== "new") return <Navigate to="/home" />;
  const picks = (focus ?? "").split(",").filter(isFocusKey).filter((k, i, all) => all.indexOf(k) === i) as FocusKey[];
  // The new-version colors are scoped to .redesign-step3.
  return (
    <div className="redesign-step3">
      <MatchFlow step={step ?? null} focusParam={picks} edit={edit === "1"} />
    </div>
  );
}
