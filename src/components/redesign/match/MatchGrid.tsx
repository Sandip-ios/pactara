import "./match.css";
import { gridLayout } from "@/lib/workout-match-grid";
import { doseLabel, type MatchMove } from "@/lib/workout-match";
import type { LibraryExercise } from "@/lib/exercise-library";

/** Exercise grid on a match card: 3 columns of square tiles, start/peak images rippling across tiles. */
export function MatchGrid({ moves, map, gap = 4, radius = 14, doses = true, animate = true }: {
  moves: readonly MatchMove[];
  map: ReadonlyMap<string, LibraryExercise>;
  gap?: number;
  radius?: number;
  doses?: boolean;
  animate?: boolean;
}) {
  const layout = gridLayout(moves.length);
  return (
    <div className="grid w-full grid-cols-3" style={{ gap, gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`, aspectRatio: `3 / ${layout.rows}` }}>
      {layout.tiles.map((t, i) => {
        const m = moves[t.index];
        if (!m) return null;
        const ex = map.get(m.exerciseId);
        return (
          <div
            key={`${m.exerciseId}-${i}`}
            className="relative overflow-hidden"
            style={{ gridColumn: `span ${t.colSpan}`, gridRow: `span ${t.rowSpan}`, borderRadius: radius, background: ex?.imageBg ?? "#D8F1FD" }}
          >
            {ex?.imageStart && <img src={ex.imageStart} alt="" className={`absolute inset-0 h-full w-full ${t.colSpan > 1 || t.rowSpan > 1 ? "object-contain" : "object-cover"}`} />}
            {animate && ex?.imagePeak && (
              <img src={ex.imagePeak} alt="" className={`match-peak absolute inset-0 h-full w-full ${t.colSpan > 1 || t.rowSpan > 1 ? "object-contain" : "object-cover"}`} style={{ animationDelay: `${(i * 0.23).toFixed(2)}s` }} />
            )}
            {t.more > 0 ? (
              <span className="absolute inset-0 flex items-center justify-center text-[22px] font-extrabold text-white" style={{ background: "rgba(28,25,23,.55)" }}>+{t.more}</span>
            ) : (
              doses && <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-[3px] text-[12px] font-bold text-white" style={{ background: "rgba(28,25,23,.78)" }}>{doseLabel(m.dose)}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}
