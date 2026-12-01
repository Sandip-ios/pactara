import type { ReactNode } from "react";
import { Pause, Play } from "lucide-react";
import { useDemoCycle } from "@/lib/use-demo-cycle";
import type { LibraryExercise } from "@/lib/exercise-library";

const INK = "#1C1917";

/** Looping start/finish demo shared by the exercise page and the Discover sheet. */
export function ExerciseDemo({
  ex,
  className,
  children,
  fit = "cover",
  figurePad,
}: {
  ex: LibraryExercise;
  className: string;
  children?: ReactNode;
  /** "contain" shows the whole drawing on the image background. */
  fit?: "cover" | "contain";
  /** With "contain", insets the drawing so it sits between the back button and the pill. */
  figurePad?: { top: number; bottom: number };
}) {
  const fitClass = fit === "contain" ? "object-contain" : "object-cover";
  const d = useDemoCycle(ex.imageStart, ex.imagePeak, ex.imageBg ?? "#D8F1FD");
  const pad = figurePad ? { top: figurePad.top, bottom: figurePad.bottom } : undefined;
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: ex.imageStart ? d.bg : "#D8F1FD" }}>
      <div className="absolute inset-0" style={pad}>
        {ex.imageStart && <img ref={d.startRef} src={ex.imageStart} alt={`${ex.name}, start position`} onLoad={d.sample} className={`absolute inset-0 h-full w-full ${fitClass} object-center`} />}
        {d.hasTwo && (
          <img src={ex.imagePeak!} alt={`${ex.name}, finish position`} className={`absolute inset-0 h-full w-full ${fitClass} object-center`} style={{ opacity: d.showTop ? 1 : 0, transition: d.fade }} />
        )}
      </div>
      {children}
      {d.hasTwo && (
        <div className="absolute bottom-[14px] left-4 right-4 flex items-center justify-between">
          <div className="flex gap-1 rounded-full p-1" style={{ background: "rgba(255,255,255,.85)" }} aria-hidden>
            {(["Start", "Finish"] as const).map((l) => {
              const on = (l === "Finish") === d.showTop;
              return (
                <span key={l} className="flex h-8 items-center rounded-[16px] px-[14px] text-[13px] font-bold" style={{ background: on ? INK : "transparent", color: on ? "#FFFFFF" : "#57534E", transition: d.reduced ? "none" : "background 200ms, color 200ms" }}>
                  {l}
                </span>
              );
            })}
          </div>
          <button type="button" onClick={() => d.setPaused((p) => !p)} aria-label={d.playing ? "Pause demo" : "Play demo"} className="flex h-11 w-11 items-center justify-center rounded-full bg-white" style={{ color: INK, boxShadow: "0 1px 3px rgba(20,18,24,.12)" }}>
            {d.playing ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>
        </div>
      )}
    </div>
  );
}
