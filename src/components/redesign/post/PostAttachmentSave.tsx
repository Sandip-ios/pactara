import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getPostAttachmentSaved, togglePostAttachment } from "@/lib/post-attachment.functions";
import { MY_WORKOUTS_KEY, refreshLibrarySoon } from "@/lib/exercise-library";
import { newToast } from "../new-toast";
import { getCheckInWorkout, toggleCheckInWorkout } from "@/lib/checkin-workout.functions";
export function PostAttachmentSave({ postId, kind, checkIn = false, variant = "compact", onOpenSaved }: { postId: string; kind: "workout" | "meal"; checkIn?: boolean; variant?: "compact" | "sheet"; onOpenSaved?: () => void }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const get = useServerFn(getPostAttachmentSaved);
  const toggle = useServerFn(togglePostAttachment);
  const getCheckIn = useServerFn(getCheckInWorkout);
  const toggleCheckIn = useServerFn(toggleCheckInWorkout);
  const change = checkIn ? toggleCheckIn : toggle;
  const key = [checkIn ? "checkin-attachment" : "post-attachment", kind, postId];
  const saved = useQuery({
    queryKey: key,
    queryFn: async () => checkIn ? !!(await getCheckIn({ data: { postId, kind } })).savedWorkoutId : get({ data: { postId, kind } }),
    staleTime: 30_000,
  });
  const [busy, setBusy] = useState(false);
  const added = saved.data === true;
  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await change({ data: { postId, kind, on: !added } });
      qc.setQueryData(key, result.added);
      if (checkIn) void qc.invalidateQueries({ queryKey: ["checkin-workout", postId] });
      void qc.invalidateQueries({ queryKey: kind === "workout" ? MY_WORKOUTS_KEY : ["my-meals"] });
      if (kind === "workout" && result.added) void refreshLibrarySoon(qc);
      if (added && !result.added) {
        newToast(`Removed from your ${kind === "workout" ? "workouts" : "meals"}`, {
          undo: () => {
            void change({ data: { postId, kind, on: true } }).then((restored) => {
              qc.setQueryData(key, restored.added);
              if (checkIn) void qc.invalidateQueries({ queryKey: ["checkin-workout", postId] });
              void qc.invalidateQueries({ queryKey: kind === "workout" ? MY_WORKOUTS_KEY : ["my-meals"] });
            }).catch(() => newToast("Couldn't undo. Try again."));
          },
        });
      }
    } catch {
      newToast("Couldn't save. Try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button
      variant="ghost"
      disabled={busy || saved.isPending || saved.isError}
      onClick={(e) => {
        e.stopPropagation();
        if (variant === "sheet" && added) {
          onOpenSaved?.();
          void navigate({ to: "/workouts" });
          return;
        }
        void run();
      }}
      aria-pressed={added}
      className={variant === "sheet"
        ? `flex h-[52px] w-full shrink-0 items-center justify-center gap-2 rounded-full text-[16px] font-bold [&_svg]:size-[18px] ${added ? "bg-[var(--new-profile-plan-current)] text-[var(--new-purple-text)] hover:bg-[var(--new-profile-plan-current)] hover:text-[var(--new-purple-text)]" : "bg-[var(--new-purple)] text-[var(--new-white)] hover:bg-[var(--new-purple)] hover:text-[var(--new-white)]"}`
        : `new-post-section-save ${kind} ${added ? "added" : ""}`}
    >
      {added ? <Check size={16} /> : <Plus size={16} />}{" "}
      {variant === "sheet" ? (added ? "Saved · Open in Workouts" : busy ? "Saving…" : "Save to my workouts") : added ? "Added" : `Add to my ${kind === "workout" ? "workouts" : "meals"}`}
    </Button>
  );
}
