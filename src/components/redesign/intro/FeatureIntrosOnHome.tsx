import { useMemo } from "react";
import { HOME_INTROS, homeIntrosFor } from "@/lib/feature-intro";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";
import { useFeatureIntroOnHome } from "./FeatureIntro";
import { NewInPactaraSheet } from "./NewInPactaraSheet";

/** The one intro Home opens by itself: "New in Pactara", once per member. Closing any way marks it seen. */
export function FeatureIntrosOnHome() {
  const { enabled, ready } = useMealPlansFlag();
  const introIds = useMemo(() => homeIntrosFor(HOME_INTROS, { enabled, ready }), [enabled, ready]);
  const { open, setOpen } = useFeatureIntroOnHome(introIds);
  return <NewInPactaraSheet open={open} onOpenChange={setOpen} />;
}
