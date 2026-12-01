import { Trophy } from "lucide-react";
import { ConfettiBurst } from "@/components/ConfettiBurst";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Plan } from "@/lib/workout-plans";
import { INK, MUTED, PURPLE, PURPLE_SOFT } from "./PlanBits";

/** The existing plan-complete celebration, shared by both Discover versions. */
export function PlanCompleteDialog({ completed, next, onCloseComplete, openPlan }: {
  completed: Plan | null;
  next: Plan | null;
  onCloseComplete: () => void;
  openPlan: (slug: string) => void;
}) {
  return (
      <Dialog open={!!completed} onOpenChange={(o) => !o && onCloseComplete()}>
        <DialogContent className="max-w-[340px] rounded-[20px] border-0 p-6 text-center">
          {completed && <ConfettiBurst />}
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full" style={{ background: PURPLE_SOFT }}>
            <Trophy size={26} color={PURPLE} />
          </div>
          <DialogTitle className="mt-2 text-[24px] font-black tracking-tight">Plan complete</DialogTitle>
          <DialogDescription className="text-[15px]" style={{ color: MUTED }}>
            You finished {completed?.name}. Every workout counted.
          </DialogDescription>
          {next && (
            <button
              type="button"
              onClick={() => {
                onCloseComplete();
                openPlan(next.slug);
              }}
              className="mt-2 w-full rounded-2xl bg-white p-3 text-left ring-1 ring-neutral-200"
            >
              <div className="text-[12px] font-bold uppercase tracking-wide" style={{ color: PURPLE }}>
                Up next
              </div>
              <div className="text-[16px] font-bold" style={{ color: INK }}>
                {next.name}
              </div>
              <div className="text-[13px]" style={{ color: MUTED }}>
                {next.weeks} weeks · {next.daysPerWeek} days a week · {next.minutes} min
              </div>
            </button>
          )}
          <button
            type="button"
            onClick={onCloseComplete}
            className="mt-1 h-12 w-full rounded-2xl text-[16px] font-semibold text-white"
            style={{ background: PURPLE }}
          >
            Done
          </button>
        </DialogContent>
      </Dialog>
  );
}
