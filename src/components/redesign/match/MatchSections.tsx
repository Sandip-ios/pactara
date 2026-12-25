import type { LibraryExercise } from "@/lib/exercise-library";
import { doseLabel, partsText, type Dose, type MatchMove } from "@/lib/workout-match";

const INK = "#1C1917";
const MUTED = "#78716C";
const PURPLE_INK = "#6D28D9";
const HAIR = "#F0EDE9";

/** The small caps line over a block of a workout ("Warm-up · 5 min", "The workout · Big moves first" with the sets on the right). */
export function SectionLabel({ left, right, flush = false }: { left: string; right?: string; /** No space of its own: the list it sits in already has gaps. */ flush?: boolean }) {
  return (
    <div className={`${flush ? "" : "mb-2 mt-5 "}flex items-center justify-between text-[12px] font-extrabold uppercase tracking-[0.6px]`} style={{ color: MUTED }}>
      <span>{left}</span>
      {right && <span>{right}</span>}
    </div>
  );
}

/** A workout's moves as rows: drawing, name, the parts it trains and the dose. Shared by Workout Match and the full workout view. */
export function MoveList({ moves, map, numbered, dose = doseLabel }: {
  moves: readonly MatchMove[];
  map: ReadonlyMap<string, LibraryExercise>;
  /** Exercises are numbered; warm-up moves are not. */
  numbered: boolean;
  /** How a dose is written; Workout Match keeps its short "3×10". */
  dose?: (d: Dose) => string;
}) {
  return (
    <ol className="m-0 list-none p-0">
      {moves.map((m, i) => {
        const ex = map.get(m.exerciseId);
        return (
          <li key={`${m.exerciseId}-${i}`} className="flex items-center gap-3 py-2" style={{ borderTop: i ? `1px solid ${HAIR}` : undefined }}>
            <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-[12px]" style={{ background: ex?.imageBg ?? "#D8F1FD" }}>
              {ex?.imageStart && <img src={ex.imageStart} alt="" loading="lazy" className="h-full w-full object-cover" />}
              {numbered && <span className="absolute left-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-extrabold text-white" style={{ background: INK }}>{i + 1}</span>}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-bold leading-[1.25]">{m.name}</span>
              {m.parts.length > 0 && <span className="mt-0.5 block truncate text-[12px]" style={{ color: MUTED }}>{partsText(m.parts)}</span>}
            </span>
            <span className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[13px] font-extrabold" style={{ background: "#EDE9FE", color: PURPLE_INK }}>{dose(m.dose)}</span>
          </li>
        );
      })}
    </ol>
  );
}
