import { useNavigate } from "@tanstack/react-router";
import { Check, Clock, Heart, X } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { NewSheet, NewSheetButton } from "@/components/redesign/NewSheet";
import { useExerciseLibrary, type LibraryExercise } from "@/lib/exercise-library";
import { WORKOUT_MATCH_INTRO } from "@/lib/feature-intro";
import { useFeatureIntroOnHome, useMarkFeatureIntroSeen } from "./FeatureIntro";
import "./intro.css";

const HERO_NAMES = ["barbell row", "pull-up", "hammer curl", "face pull"];
const FALLBACK_TINT = "#D8F1FD";

function pickHeroExercises(list: readonly LibraryExercise[] | undefined): (LibraryExercise | null)[] {
  const withImg = (list ?? []).filter((e) => e.imageStart);
  const picked: LibraryExercise[] = [];
  for (const name of HERO_NAMES) {
    const hit = withImg.find((e) => e.name.toLowerCase().includes(name) && !picked.includes(e));
    if (hit) picked.push(hit);
  }
  for (const e of withImg) if (picked.length < 4 && !picked.includes(e)) picked.push(e);
  return [0, 1, 2, 3].map((i) => picked[i] ?? null);
}

function Hero() {
  const { data } = useExerciseLibrary();
  const tiles = pickHeroExercises(data);
  return (
    <div aria-hidden className="relative mx-0 flex h-[230px] items-center justify-center overflow-hidden rounded-[20px] bg-[#F3EEFF]">
      <div className="absolute h-[170px] w-[150px] rounded-[18px] bg-white/70 shadow-sm" style={{ transform: "rotate(-6deg) translateX(-14px)" }} />
      <div className="absolute h-[170px] w-[150px] rounded-[18px] bg-white/85 shadow-sm" style={{ transform: "rotate(5deg) translateX(14px)" }} />
      <div className="wm-intro-top absolute flex h-[176px] w-[156px] flex-col rounded-[18px] bg-white p-2 shadow-md">
        <div className="grid flex-1 grid-cols-2 grid-rows-2 gap-1.5">
          {tiles.map((ex, i) => (
            <div key={ex?.id ?? i} className="relative overflow-hidden rounded-[10px]" style={{ background: ex?.imageBg ?? FALLBACK_TINT }}>
              {ex?.imageStart && <img src={ex.imageStart} alt="" className="absolute inset-0 h-full w-full object-cover" />}
            </div>
          ))}
        </div>
        <span className="absolute left-2 top-3 rounded-[6px] border-2 border-[#16A34A] bg-white/90 px-1.5 py-[1px] text-[12px] font-black tracking-[1px] text-[#16A34A]" style={{ transform: "rotate(-12deg)" }}>MATCH</span>
      </div>
    </div>
  );
}

function Line({ icon, tint, color, children }: { icon: ReactNode; tint: string; color: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] [&>svg]:size-[18px]" style={{ background: tint, color }}>{icon}</span>
      <span className="min-w-0 text-[15px] font-semibold leading-[1.35] text-[var(--new-ink)]">{children}</span>
    </li>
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
      contentClassName="h-[85dvh] px-4"
    >
      <Button variant="ghost" size="icon" aria-label="Close" onClick={() => close(false)} className="absolute right-2 top-2 z-10 h-11 w-11 rounded-full p-0 text-[var(--new-muted)] hover:bg-transparent">
        <X className="size-5!" />
      </Button>
      <Hero />
      <div className="px-1 pt-5">
        <div className="text-[12px] font-extrabold tracking-[1px] text-[#7C3AED]">NEW · WORKOUT MATCH</div>
        <p className="mt-1.5 text-[28px] font-black leading-[1.1] tracking-[-0.5px] text-[#1C1917]" aria-hidden>Swipe to find today's workout</p>
        <ul className="m-0 mt-5 flex list-none flex-col gap-3.5 p-0">
          <Line icon={<Heart />} tint="#EDE4FF" color="#7C3AED">Swipe right on a workout you like, left to skip.</Line>
          <Line icon={<Check />} tint="#DCFCE7" color="#15803D">Every match works every part of the muscles you pick.</Line>
          <Line icon={<Clock />} tint="#FFEDD5" color="#C2410C">Fits your time, your equipment and your level.</Line>
        </ul>
        <NewSheetButton
          className="mt-6"
          onClick={() => {
            close(false);
            void navigate({ to: "/match" });
          }}
        >
          Try Workout Match
        </NewSheetButton>
        <Button variant="ghost" onClick={() => close(false)} className="mt-1 h-11 w-full text-[15px] font-semibold text-[#78716C] hover:bg-transparent">
          Maybe later
        </Button>
      </div>
    </NewSheet>
  );
}

/** New Home: shows the Workout Match intro once per account. */
export function WorkoutMatchIntroOnHome() {
  const { open, setOpen } = useFeatureIntroOnHome(WORKOUT_MATCH_INTRO);
  return <WorkoutMatchIntroSheet open={open} onOpenChange={setOpen} />;
}
