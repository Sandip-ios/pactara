import { INSTAGRAM_IMPORT_INTRO, WORKOUT_MATCH_INTRO } from "@/lib/feature-intro";
import { useFeatureIntroOnHome } from "./FeatureIntro";
import { InstagramImportIntroSheet } from "./InstagramImportIntroSheet";
import { WorkoutMatchIntroSheet } from "./WorkoutMatchIntroSheet";

const HOME_INTROS = [WORKOUT_MATCH_INTRO, INSTAGRAM_IMPORT_INTRO] as const;

/** One feature intro per Home visit, in priority order. Closing any way marks it seen. */
export function FeatureIntrosOnHome() {
  const { open, setOpen, introId } = useFeatureIntroOnHome(HOME_INTROS);
  return (
    <>
      <WorkoutMatchIntroSheet open={open && introId === WORKOUT_MATCH_INTRO} onOpenChange={setOpen} />
      <InstagramImportIntroSheet open={open && introId === INSTAGRAM_IMPORT_INTRO} onOpenChange={setOpen} />
    </>
  );
}
