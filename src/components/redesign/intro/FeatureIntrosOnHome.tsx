import { useMemo } from "react";
import { useRouteContext } from "@tanstack/react-router";
import { DISCOVER_INTRO, HOME_INTROS, INSTAGRAM_IMPORT_INTRO, WORKOUT_MATCH_INTRO, homeIntrosFor } from "@/lib/feature-intro";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";
import { useFeatureIntroOnHome } from "./FeatureIntro";
import { DiscoverIntroSheet } from "./DiscoverIntroSheet";
import { InstagramImportIntroSheet } from "./InstagramImportIntroSheet";
import { WorkoutMatchIntroSheet } from "./WorkoutMatchIntroSheet";

/** One feature intro per Home visit, in priority order. Closing any way marks it seen. */
export function FeatureIntrosOnHome() {
  // The sign-in session already carries the account's creation date: no extra request.
  const createdAt = useRouteContext({ from: "/_authenticated" }).user.created_at;
  const { enabled, ready } = useMealPlansFlag();
  const introIds = useMemo(() => homeIntrosFor(HOME_INTROS, { createdAt, meals: { enabled, ready } }), [createdAt, enabled, ready]);
  const { open, setOpen, introId } = useFeatureIntroOnHome(introIds);
  return (
    <>
      <DiscoverIntroSheet open={open && introId === DISCOVER_INTRO} onOpenChange={setOpen} />
      <WorkoutMatchIntroSheet open={open && introId === WORKOUT_MATCH_INTRO} onOpenChange={setOpen} />
      <InstagramImportIntroSheet open={open && introId === INSTAGRAM_IMPORT_INTRO} onOpenChange={setOpen} />
    </>
  );
}
