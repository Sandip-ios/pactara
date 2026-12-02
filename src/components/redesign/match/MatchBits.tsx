import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { MATCH_HISTORY_KEY } from "./useMatchData";
import { recordMatchEvent } from "@/lib/match.functions";
import type { FocusKey } from "@/lib/workout-match";

const INK = "#1C1917";

export function RoundButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full" style={{ background: "#F0EDE8", color: INK }}>
      {children}
    </button>
  );
}
/** Records a match history row; never blocks the flow. */
export function useRecordMatch() {
  const qc = useQueryClient();
  const fn = useServerFn(recordMatchEvent);
  return (input: { day: string; focus: FocusKey[]; signatures: string[]; action: "shown" | "match" | "skip" | "start" | "save"; workoutId?: string | null }) => {
    if (!input.signatures.length) return;
    void fn({ data: input }).then(() => qc.invalidateQueries({ queryKey: MATCH_HISTORY_KEY })).catch(() => {});
  };
}
