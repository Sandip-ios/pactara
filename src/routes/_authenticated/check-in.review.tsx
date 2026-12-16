import { createFileRoute, useBlocker, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { NewCheckInReview } from "@/components/redesign/NewCheckInReview";
import { NewSheet, NewSheetButton, NewSheetRow } from "@/components/redesign/NewSheet";
import { getWorkoutCheckIn } from "@/lib/active-workout";
import { clearCheckInDraft } from "@/lib/checkin-draft-store";
import { clearCheckInPhoto, getCheckInPhoto, setCheckInPhoto } from "@/lib/checkin-photo-store";
import { dayWord, titleFocus } from "@/lib/day-filter";
import { clearDayFilterSession, dayFilterSession, saveDayChoice, type DayChoice } from "@/lib/day-filter-store";
import { getPlanCheckIn } from "@/lib/plan-checkin";

export const Route = createFileRoute("/_authenticated/check-in/review")({
  head: () => ({ meta: [
    { title: "Pick a look · Pactara" },
    { name: "description", content: "Swipe to add a Day look to your check-in clip before you post it." },
    { property: "og:title", content: "Pick a look · Pactara" },
    { property: "og:description", content: "Swipe to add a Day look to your check-in clip before you post it." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  component: ReviewPage,
});

type Clip = { src: string; blob: Blob; isVideo: boolean; initial: DayChoice | null; word: string; pickedFrom: string | null };

/** New version only: the camera sends the clip here, and Next hands it (filtered or not) to the post screen. */
function ReviewPage() {
  const navigate = useNavigate();
  const [clip, setClip] = useState<Clip | null>(null);
  const leaving = useRef(false);

  useEffect(() => {
    const photo = getCheckInPhoto();
    if (!photo) {
      leaving.current = true;
      void navigate({ to: "/check-in/camera", replace: true });
      return;
    }
    // Back from the post screen: start again from the untouched clip, on the look chosen before.
    const session = dayFilterSession(photo.blob);
    const src = URL.createObjectURL(session.original);
    // The attached workout only carries its title, so the word comes from the focus named in it.
    const titles = [getWorkoutCheckIn()?.title, getPlanCheckIn()?.planName].filter((t): t is string => !!t);
    const named = titles.find((t) => titleFocus(t).length > 0) ?? null;
    setClip({
      src, blob: session.original, isVideo: session.original.type.startsWith("video/"), initial: session.choice,
      word: dayWord(titleFocus(named)), pickedFrom: named,
    });
    return () => URL.revokeObjectURL(src);
  }, [navigate]);

  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => current.pathname !== next.pathname && next.pathname !== "/check-in/notes" && !leaving.current && !!clip,
    withResolver: true,
    enableBeforeUnload: false,
  });
  const discard = async () => {
    if (leaving.current) return;
    leaving.current = true;
    await clearCheckInDraft();
    clearCheckInPhoto();
    clearDayFilterSession();
    blocker.reset?.();
    await navigate({ to: "/check-in/camera", replace: true });
  };

  const next = (choice: DayChoice, baked: Blob | null) => {
    if (!clip) return;
    saveDayChoice(choice, baked);
    const wanted = baked ?? clip.blob;
    if (getCheckInPhoto()?.blob !== wanted) setCheckInPhoto(wanted);
    void navigate({ to: "/check-in/notes" });
  };

  return <div className="fixed inset-0 bg-[var(--new-camera)]">
    {clip && <NewCheckInReview src={clip.src} blob={clip.blob} isVideo={clip.isVideo} defaultWord={clip.word} pickedFrom={clip.pickedFrom}
      initial={clip.initial} onBack={() => void navigate({ to: "/check-in/camera" })} onNext={next} />}
    <NewSheet open={blocker.status === "blocked"} onOpenChange={(open) => { if (!open) blocker.reset?.(); }} title="Discard this clip?" subtitle="You'll need to record again.">
      <NewSheetRow title="Discard" destructive simple onClick={() => void discard()} />
      <NewSheetButton secondary onClick={() => blocker.reset?.()}>Keep editing</NewSheetButton>
    </NewSheet>
  </div>;
}
