import { useMemo } from "react";
import { useNavigate } from "@tanstack/react-router";
import { MatchGrid } from "./MatchGrid";
import { localDay, useMatchSetup } from "./useMatchData";
import { useExerciseMap } from "@/lib/exercise-library";
import { buildMatches } from "@/lib/workout-match";

/** Home: the Workout Match entry, right under the Today card. */
export function MatchEntryCard() {
  const navigate = useNavigate();
  const { data: lib, map } = useExerciseMap();
  const { data: setup } = useMatchSetup();
  const samples = useMemo(() => {
    if (!lib?.length) return [];
    return buildMatches({
      focus: ["full"],
      equipment: setup?.equipment ?? ["gym"],
      level: setup?.level ?? "intermediate",
      goal: setup?.goal ?? "muscle",
      minutes: 30,
      library: lib,
      history: [],
      today: localDay(),
      max: 2,
    }).workouts;
  }, [lib, setup]);

  return (
    <section className="mx-4 mt-3 overflow-hidden rounded-[22px] p-[18px]" style={{ background: "linear-gradient(135deg, #8B5CF6 0%, #6D28D9 60%, #5B21B6 100%)", color: "#FFFFFF" }} aria-label="Workout Match">
      <div className="grid grid-cols-[minmax(0,1fr)_116px] items-center gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-extrabold uppercase tracking-[0.8px] opacity-80">Workout Match</div>
          <h2 className="mt-1 text-[21px] font-extrabold leading-[1.15]">Find today's workout</h2>
          <p className="mt-1 text-[14px] leading-[1.4] opacity-90">Swipe through complete workouts made for you.</p>
          <button type="button" onClick={() => void navigate({ to: "/match" })} className="mt-3 h-10 rounded-full bg-white px-4 text-[15px] font-bold" style={{ color: "#6D28D9" }}>
            Start matching
          </button>
        </div>
        <div className="relative h-[128px]" aria-hidden>
          {[1, 0].map((i) => (
            <div
              key={i}
              className="absolute w-[84px] rounded-[12px] bg-white p-1"
              style={{ top: i ? 4 : 22, left: i ? 30 : 0, transform: `rotate(${i ? 8 : -7}deg)`, boxShadow: "0 6px 16px rgba(20,18,24,.25)" }}
            >
              {samples[i] ? <MatchGrid moves={samples[i]!.moves} map={map} gap={2} radius={5} doses={false} animate={false} /> : <div className="aspect-[3/2] rounded-[6px] bg-[#EDE9FE]" />}
              <div className="mt-1 h-1.5 w-12 rounded-full bg-[#E7E3DE]" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
