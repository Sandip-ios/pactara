import { useNavigate } from "@tanstack/react-router";
import { Heart, X } from "lucide-react";
import type { CSSProperties, ReactNode } from "react";
import { NewSheet } from "@/components/redesign/NewSheet";
import { useExerciseMap, type LibraryExercise } from "@/lib/exercise-library";
import type { MatchMove } from "@/lib/workout-match";
import { MatchGrid } from "../match/MatchGrid";
import { WORKOUT_MATCH_INTRO } from "@/lib/feature-intro";
import { useFeatureIntroOnHome, useMarkFeatureIntroSeen } from "./FeatureIntro";
import "./intro.css";

const LEGS = ["goblet squat", "dumbbell romanian deadlift|romanian deadlift|rdl", "hip thrust|smith machine squat", "leg extension"];
const PULL = ["deadlift", "barbell row|bent over row", "pull-up|pull up", "dumbbell curl", "barbell curl", "machine row|seated row", "face pull"];
const DOSE = { sets: 3, reps: "10", restSeconds: 60 };

function buildMoves(patterns: string[], list: readonly LibraryExercise[] | undefined, tag: string): MatchMove[] {
  const used = new Set<string>();
  return patterns.map((pat, i) => {
    const hit = (list ?? []).find((e) => !used.has(e.id) && e.imageStart && pat.split("|").some((n) => e.name.toLowerCase().includes(n)));
    if (hit) used.add(hit.id);
    // A missing exercise falls back to MatchGrid's plain tint tile.
    return { exerciseId: hit?.id ?? `intro-${tag}-${i}`, name: hit?.name ?? pat, parts: [], dose: DOSE };
  });
}

function PreviewCard({ title, moves, map, extra, className, style }: {
  title: string; moves: MatchMove[]; map: ReadonlyMap<string, LibraryExercise>; extra?: ReactNode; className?: string; style?: CSSProperties;
}) {
  return (
    <div className={`absolute top-[40px] h-[144px] w-[140px] overflow-hidden rounded-[16px] bg-white ${className ?? ""}`} style={{ boxShadow: "0 18px 36px rgba(20,6,50,.4)", ...style }}>
      <div className="relative p-[4px]">
        <MatchGrid moves={moves} map={map} gap={2} radius={6} doses={false} animate={false} />
        <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-1.5 py-[2px] text-[8px] font-bold text-[#6D28D9]">New for you</span>
      </div>
      <div className="px-1.5 pt-0.5">
        <div className="truncate text-[11px] font-black leading-[1.2] text-[#1C1917]">{title}</div>
        {extra}
      </div>
    </div>
  );
}

function Hero({ onClose }: { onClose: () => void }) {
  const { data, map } = useExerciseMap();
  const legs = buildMoves(LEGS, data, "legs");
  const pull = buildMoves(PULL, data, "pull");
  return (
    <div className="relative h-[272px] shrink-0 overflow-hidden" style={{ background: "radial-gradient(circle at 50% 40%, rgba(255,255,255,.18), rgba(255,255,255,0) 60%), linear-gradient(160deg, #A855F7 0%, #7C3AED 45%, #4C1D95 100%)" }}>
      <div aria-hidden className="absolute left-1/2 top-[10px] h-[5px] w-9 -translate-x-1/2 rounded-[3px] bg-white/55" />
      <button type="button" aria-label="Close" onClick={onClose} className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center">
        <span className="flex h-9 w-9 items-center justify-center rounded-full text-white" style={{ background: "rgba(255,255,255,.2)" }}><X size={18} /></span>
      </button>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <PreviewCard
          title="Legs Builder"
          moves={legs}
          map={map}
          style={{ left: "calc(50% - 68px - 70px)", transform: "rotate(-6deg)" }}
          extra={<>
            <div className="truncate text-[8.5px] leading-[1.3] font-bold text-[#15803D]">✓ Works the main parts of your legs</div>
            <div className="mt-[3px] flex flex-nowrap gap-[2px]">
              {["30 min", "Full gym", "Intermediate"].map((c, i) => (
                <span key={c} className="whitespace-nowrap rounded-full px-[4px] py-[1px] text-[7px] font-bold" style={i === 0 ? { background: "#EDE9FE", color: "#6D28D9" } : { background: "#F5F2EC", color: "#44403C" }}>{c}</span>
              ))}
            </div>
          </>}
        />
        <PreviewCard title="Pull Builder" moves={pull} map={map} className="wm-intro-right" style={{ left: "calc(50% + 70px - 70px)", top: 46 }} />
        <div className="absolute left-1/2 top-[177px] flex -translate-x-1/2 gap-[18px]">
          <span className="flex h-[58px] w-[58px] items-center justify-center rounded-full bg-white text-[#DC2626]" style={{ boxShadow: "0 8px 20px rgba(20,6,50,.35)" }}><X size={26} strokeWidth={3} /></span>
          <span className="flex h-[58px] w-[58px] items-center justify-center rounded-full bg-white text-[#7C3AED]" style={{ boxShadow: "0 8px 20px rgba(20,6,50,.35)" }}><Heart size={24} fill="currentColor" /></span>
        </div>
      </div>
    </div>
  );
}

/** The Workout Match intro sheet. Closing it any way marks it seen. */
export function WorkoutMatchIntroSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const navigate = useNavigate();
  const markSeen = useMarkFeatureIntroSeen();
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) markSeen(WORKOUT_MATCH_INTRO);
  };
  return (
    <NewSheet
      open={open}
      onOpenChange={close}
      title="Swipe to find today's workout"
      hideTitle
      description="Workout Match: swipe through workouts made for your muscles, time and gear."
      contentClassName="h-[74dvh] overflow-hidden p-0 pt-0 pb-0 [&>div[aria-hidden]:first-child]:hidden"
      childrenClassName="flex min-h-0 flex-1 flex-col"
    >
      <Hero onClose={() => close(false)} />
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-[26px] text-center">
        <div className="text-[12px] font-extrabold tracking-[1px] text-[#7C3AED]">NEW · WORKOUT MATCH</div>
        <p aria-hidden className="mt-1.5 text-[27px] font-black leading-[1.12] tracking-[-0.5px] text-[#1C1917]">Swipe to find today's workout</p>
        <p className="mt-2.5 text-[15px] leading-[1.45] text-[#57534E]">Swipe right on a workout you like, left to skip. Every match fits your time, your equipment and the muscles you pick.</p>
      </div>
      <div className="shrink-0 px-6 pt-4 pb-[calc(max(env(safe-area-inset-bottom),16px)+14px)]">
        <button
          type="button"
          onClick={() => {
            close(false);
            void navigate({ to: "/match" });
          }}
          className="h-[52px] w-full rounded-full bg-[#7C3AED] text-[17px] font-bold text-white"
        >
          Try Workout Match
        </button>
        <button type="button" onClick={() => close(false)} className="mt-1 h-11 w-full text-[15px] font-bold text-[#78716C]">
          Maybe later
        </button>
      </div>
    </NewSheet>
  );
}

/** New Home: shows the Workout Match intro once per account. */
export function WorkoutMatchIntroOnHome() {
  const { open, setOpen } = useFeatureIntroOnHome(WORKOUT_MATCH_INTRO);
  return <WorkoutMatchIntroSheet open={open} onOpenChange={setOpen} />;
}
