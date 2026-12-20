import { useState } from "react";
import { ArrowRight, Instagram, Play, X } from "lucide-react";
import { NewSheet } from "@/components/redesign/NewSheet";
import { ImportSheet } from "@/components/redesign/import/ImportSheet";
import { INSTAGRAM_IMPORT_INTRO } from "@/lib/feature-intro";
import { useExerciseMap } from "@/lib/exercise-library";
import { useMarkFeatureIntroSeen } from "./FeatureIntro";

const EXERCISES = ["Hack Squat", "Leg Extension", "Romanian Deadlift", "Seated Leg Curl"] as const;
const FALLBACK_TINTS = ["#D8F1FD", "#EDE9FE", "#FCE7F3", "#DCFCE7"] as const;

function Hero({ onClose }: { onClose: () => void }) {
  const { data } = useExerciseMap();
  const exercises = EXERCISES.map((name) => (data ?? []).find((exercise) => exercise.name.toLowerCase() === name.toLowerCase()));

  return (
    <div data-testid="instagram-import-intro-hero" className="relative h-[272px] shrink-0 overflow-hidden" style={{ background: "radial-gradient(circle at 50% 40%, rgba(255,255,255,.18), rgba(255,255,255,0) 60%), linear-gradient(160deg, #A855F7 0%, #7C3AED 45%, #4C1D95 100%)" }}>
      <div aria-hidden className="absolute left-1/2 top-[10px] h-[5px] w-9 -translate-x-1/2 rounded-[3px] bg-white/55" />
      <button type="button" aria-label="Close" onClick={onClose} className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center">
        <span className="flex h-9 w-9 items-center justify-center rounded-full text-white" style={{ background: "rgba(255,255,255,.2)" }}><X size={18} /></span>
      </button>
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute left-[52px] top-[46px] h-[178px] w-[104px] overflow-hidden rounded-[16px]" style={{ transform: "rotate(-7deg)", boxShadow: "0 18px 36px rgba(20,6,50,.4)", background: "linear-gradient(155deg, #3b3530 0%, #1f1b18 52%, #0f0d0c 100%)" }}>
          <div className="absolute inset-0" style={{ background: "radial-gradient(circle at 12% 20%, rgba(251,146,60,.34), transparent 45%), radial-gradient(circle at 90% 58%, rgba(244,114,182,.25), transparent 48%)" }} />
          <span className="absolute left-[10px] top-[10px] flex h-6 w-6 items-center justify-center rounded-[7px] text-white" style={{ background: "linear-gradient(135deg, #FBBF24 0%, #F97316 30%, #EC4899 66%, #8B5CF6 100%)" }}><Instagram size={15} strokeWidth={2.2} /></span>
          <span className="absolute left-1/2 top-[78px] flex h-[38px] w-[38px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 text-white" style={{ background: "rgba(255,255,255,.2)" }}><Play size={17} fill="currentColor" className="ml-0.5" /></span>
          <div className="absolute inset-x-0 bottom-0 px-2 pb-2.5 pt-8 text-[9px] font-bold leading-[1.3] text-white" style={{ background: "linear-gradient(transparent, rgba(15,13,12,.94))" }}>The leg routine that grows legs 🔥</div>
        </div>

        <span className="absolute left-[166px] top-[112px] flex h-[46px] w-[46px] items-center justify-center rounded-full bg-white text-[#7C3AED]" style={{ boxShadow: "0 12px 26px rgba(20,6,50,.34)" }}><ArrowRight size={24} strokeWidth={2.6} /></span>

        <div className="absolute left-[206px] top-[30px] w-[138px] rounded-[16px] bg-white p-1" style={{ transform: "rotate(5deg)", boxShadow: "0 18px 36px rgba(20,6,50,.4)" }}>
          <div data-testid="instagram-import-exercise-grid" className="relative grid grid-cols-2 gap-[3px]">
            {exercises.map((exercise, index) => (
              <div key={EXERCISES[index]} className="relative h-11 overflow-hidden rounded-[7px]" style={{ background: exercise?.imageBg ?? FALLBACK_TINTS[index] ?? "#EDE9FE" }}>
                {exercise?.imageStart && <img src={exercise.imageStart} alt="" width={64} height={44} className="h-full w-full object-cover" />}
              </div>
            ))}
            <span className="absolute left-1 top-1 rounded-full bg-[#DCFCE7] px-1.5 py-[2px] text-[8px] font-extrabold text-[#15803D] shadow-sm">✓ Saved</span>
          </div>
          <div className="px-1 pb-1 pt-1.5">
            <div className="whitespace-nowrap text-[11px] font-black leading-[1.2] text-[#1C1917]">Optimal Leg Split</div>
            <div className="mt-[2px] whitespace-nowrap text-[8px] font-semibold leading-[1.25] text-[#78716C]">2 workouts · 11 exercises</div>
          </div>
        </div>

        <div className="absolute left-[214px] top-[204px] flex h-[46px] w-[132px] items-center gap-[7px] rounded-[14px] bg-white p-1.5" style={{ transform: "rotate(-3deg)", boxShadow: "0 14px 28px rgba(20,6,50,.34)" }}>
          <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[9px] text-[17px]" style={{ background: "linear-gradient(145deg, #FFEDD5, #FED7AA)" }}>🥩</span>
          <span className="min-w-0 whitespace-nowrap">
            <span className="block text-[9.5px] font-black leading-[1.25] text-[#1C1917]">Steak &amp; veggies</span>
            <span className="mt-[2px] block text-[7.5px] font-bold leading-[1.2] text-[#9A3412]">~663 cal</span>
          </span>
        </div>
      </div>
    </div>
  );
}

/** Instagram import intro. Closing it any way marks it seen. */
export function InstagramImportIntroSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const markSeen = useMarkFeatureIntroSeen();
  const [importOpen, setImportOpen] = useState(false);
  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) markSeen(INSTAGRAM_IMPORT_INTRO);
  };

  return (
    <>
      <NewSheet
        open={open}
        onOpenChange={close}
        title="Turn any reel into a workout or meal"
        hideTitle
        description="Paste an Instagram reel link and turn it into a workout or meal you can save and follow."
        contentClassName="h-[74dvh] overflow-hidden p-0 pt-0 pb-0 [&>div[aria-hidden]:first-child]:hidden"
        childrenClassName="flex min-h-0 flex-1 flex-col"
      >
        <Hero onClose={() => close(false)} />
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pt-[26px] text-center">
          <div className="text-[12px] font-extrabold tracking-[1px] text-[#7C3AED]">NEW · IMPORT FROM INSTAGRAM</div>
          <p aria-hidden className="mt-1.5 text-[27px] font-black leading-[1.12] tracking-[-0.5px] text-[#1C1917]">Turn any reel into a workout or meal</p>
          <p className="mt-2.5 text-[15px] leading-[1.45] text-[#57534E]">Paste a link to an Instagram reel. We read the video and turn it into a workout or meal you can save and follow, with the creator credited.</p>
        </div>
        <div className="shrink-0 px-6 pt-4 pb-[calc(max(env(safe-area-inset-bottom),16px)+14px)]">
          <button
            type="button"
            onClick={() => {
              close(false);
              setImportOpen(true);
            }}
            className="h-[52px] w-full rounded-full bg-[#7C3AED] text-[17px] font-bold text-white"
          >
            Import a reel
          </button>
          <button type="button" onClick={() => close(false)} className="mt-1 h-11 w-full text-[15px] font-bold text-[#78716C]">
            Maybe later
          </button>
        </div>
      </NewSheet>
      <ImportSheet open={importOpen} onOpenChange={setImportOpen} />
    </>
  );
}
