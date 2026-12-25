import { useEffect, useRef, useState, type RefObject } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Bookmark, Play, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useExerciseMap } from "@/lib/exercise-library";
import { getActiveWorkout } from "@/lib/active-workout";
import { dailyCounts, dailyMain, dailyViewerMeta, dailyViewerStep, dailyWarmup, type DailyStoryCard } from "@/lib/daily-workout";
import { DAILY_WORKOUT_COVER_FALLBACK, sampleCoverColor } from "@/lib/daily-workout-cover";
import { doseText } from "@/lib/week-plan";
import { MAIN_LABEL, WARMUP_LABEL, type FocusKey } from "@/lib/workout-match";
import { useMatchActions } from "../match/MatchDeck";
import { MoveList, SectionLabel } from "../match/MatchSections";

const SLIDE_MS = 2400;
const SWIPE_PX = 56;

/** Cycles start/finish within each slide, then the cover images; static first start image with reduced motion. */
function useCrossfade(count: number) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [tick, setTick] = useState(0);
  const [visible, setVisible] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  useEffect(() => {
    if (!el) {
      setVisible(false);
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(([e]) => setVisible(!!e?.isIntersecting), { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, [el]);
  const animating = visible && !reduced && count > 0;
  useEffect(() => {
    if (!animating) return;
    const t = window.setInterval(() => setTick((v) => v + 1), SLIDE_MS / 2);
    return () => window.clearInterval(t);
  }, [animating]);
  useEffect(() => setTick(0), [count]);
  return {
    ref: setEl,
    idx: reduced ? 0 : Math.floor(tick / 2) % Math.max(count, 1),
    showPeak: !reduced && tick % 2 === 1,
    reduced,
  };
}

/** Full-screen tabbed viewer for Home's daily workouts; workouts never auto-advance. */
export function DailyWorkoutViewer({ cards, openKey, userId, today, onOpenKey, onClose, onPickToday, splitPart = null }: {
  cards: DailyStoryCard[];
  openKey: string;
  userId: string;
  today: string;
  onOpenKey: (key: string) => void;
  onClose: () => void;
  /** Remembers a non-today group as today's focus once it is started. */
  onPickToday: (focus: FocusKey[]) => void;
  /** The cards are the split's own workout for the day: starting one counts for the split (no body-part swap is saved). */
  splitPart?: string | null;
}) {
  const found = cards.findIndex((c) => c.key === openKey);
  const index = found < 0 ? 0 : found;
  const card = cards[index];
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number; top: boolean; cover: boolean } | null>(null);

  useEffect(() => {
    tabsRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [openKey]);

  const go = (delta: number) => {
    const next = cards[dailyViewerStep(index, delta, cards.length)];
    if (next && next.key !== card?.key) onOpenKey(next.key);
  };
  if (!card) return null;

  return (
    <DialogPrimitive.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Content
          ref={contentRef}
          aria-describedby={undefined}
          aria-label={`${card.daily.workout.name} workout`}
          className="redesign-step3 fixed inset-0 z-[65] flex flex-col bg-white outline-none"
          style={{ color: "#1C1917" }}
          onKeyDown={(e) => {
            if (!contentRef.current?.contains(e.target as Node)) return;
            if (e.key === "ArrowLeft") go(-1);
            if (e.key === "ArrowRight") go(1);
          }}
          onTouchStart={(e) => {
            // Sheets opened from here portal out but still bubble through React.
            const t = e.touches[0];
            touch.current = t && contentRef.current?.contains(e.target as Node) ? { x: t.clientX, y: t.clientY, top: (scrollRef.current?.scrollTop ?? 0) <= 0, cover: !!(e.target as Element).closest('[data-workout-cover]') } : null;
          }}
          onTouchEnd={(e) => {
            const start = touch.current;
            touch.current = null;
            const t = e.changedTouches[0];
            if (!start || !t) return;
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (start.cover && Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
            else if (dy >= SWIPE_PX * 1.5 && dy > Math.abs(dx) * 1.5 && start.top) onClose();
          }}
        >
          <div className="shrink-0 px-4 pt-new-top">
            <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] items-center">
              <span aria-hidden />
              <DialogPrimitive.Title className="text-center text-[17px] font-bold">Workouts for today</DialogPrimitive.Title>
              <DialogPrimitive.Close aria-label="Close" className="-mr-2 flex h-11 w-11 items-center justify-center rounded-full" style={{ color: "#1C1917" }}>
                <X size={24} aria-hidden />
              </DialogPrimitive.Close>
            </div>
          </div>

          <div ref={tabsRef} role="tablist" aria-label="Today's workouts" className="flex shrink-0 gap-2 overflow-x-auto px-4 pb-3 pt-2">
            {cards.map((c) => (
              <button key={c.key} id={`daily-tab-${c.key}`} type="button" role="tab" aria-selected={c.key === card.key} aria-controls="daily-workout-panel" tabIndex={c.key === card.key ? 0 : -1}
                onClick={() => onOpenKey(c.key)}
                onKeyDown={(e) => {
                  const nextIndex = e.key === "Home" ? 0 : e.key === "End" ? cards.length - 1 : e.key === "ArrowLeft" ? dailyViewerStep(index, -1, cards.length) : e.key === "ArrowRight" ? dailyViewerStep(index, 1, cards.length) : null;
                  const next = nextIndex === null ? undefined : cards[nextIndex];
                  if (!next) return;
                  e.preventDefault();
                  e.stopPropagation();
                  onOpenKey(next.key);
                  document.getElementById(`daily-tab-${next.key}`)?.focus();
                }}
                className="flex h-9 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-semibold"
                style={{ background: c.key === card.key ? "#1C1917" : "#F5F2EE", color: c.key === card.key ? "#FFFFFF" : "#1C1917" }}>
                {c.isToday && <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: "#7C3AED" }} />}
                {c.daily.title}
              </button>
            ))}
          </div>

          <ViewerPage
              key={card.key}
              scrollRef={scrollRef}
              card={card}
              userId={userId}
              today={today}
              onPickToday={onPickToday}
              splitPart={splitPart && (card.isToday || cards.length === 1) ? splitPart : null}
            />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function ViewerPage({ scrollRef, card, userId, today, onPickToday, splitPart }: {
  scrollRef: RefObject<HTMLDivElement | null>;
  card: DailyStoryCard;
  userId: string;
  today: string;
  onPickToday: (focus: FocusKey[]) => void;
  splitPart: string | null;
}) {
  const { map } = useExerciseMap();
  const { daily, focus } = card;
  const actions = useMatchActions(userId, { day: today, focus });
  const main = dailyMain(daily.workout);
  const warm = dailyWarmup(daily.workout);
  const pictured = (m: { exerciseId: string }) => !!map.get(m.exerciseId)?.imageStart;
  // The cover starts on the first main lift; a warm-up drawing only stands in when no exercise has one.
  const slides = main.some(pictured) ? main.filter(pictured) : warm.filter(pictured);
  const fade = useCrossfade(slides.length);
  const current = slides[fade.idx];
  const currentExercise = current ? map.get(current.exerciseId) : undefined;
  const slideKey = current ? `${current.exerciseId}-${fade.idx}` : "";
  const startRef = useRef<HTMLImageElement | null>(null);
  const [sampled, setSampled] = useState<{ key: string; color: string } | null>(null);
  const sample = (key: string) => {
    const img = startRef.current;
    const color = img ? sampleCoverColor(img) : null;
    if (color) setSampled({ key, color });
  };
  useEffect(() => {
    if (!slideKey || currentExercise?.imageBg) return;
    if (startRef.current?.complete) sample(slideKey);
  }, [currentExercise?.imageBg, slideKey]);

  const next = slides.length > 1 ? slides[(fade.idx + 1) % slides.length] : undefined;
  const nextExercise = next ? map.get(next.exerciseId) : undefined;
  const nextStart = nextExercise?.imageStart;
  const nextPeak = nextExercise?.imagePeak;
  useEffect(() => {
    for (const src of [nextStart, nextPeak]) {
      if (!src) continue;
      const img = new Image();
      img.src = src;
    }
  }, [nextStart, nextPeak]);

  const coverBg = currentExercise?.imageBg ?? (sampled?.key === slideKey ? sampled.color : null) ?? DAILY_WORKOUT_COVER_FALLBACK;
  const { sets } = dailyCounts(daily.workout);
  const mask = "linear-gradient(90deg, transparent 0%, #000 8%, #000 92%, transparent 100%)";
  const start = () => {
    // Same as the old chips: the group you actually train becomes today's pick.
    if (splitPart) return actions.start(daily.workout, { splitPart });
    if (!card.isToday && !getActiveWorkout()) onPickToday(focus);
    actions.start(daily.workout);
  };

  return (
    <>
      <div ref={scrollRef} id="daily-workout-panel" role="tabpanel" aria-labelledby={`daily-tab-${card.key}`} className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
      <div data-workout-cover className="relative mx-4 mt-1 h-[250px] overflow-hidden rounded-[18px]" style={{ background: coverBg, transition: fade.reduced ? "none" : "background-color 350ms ease-in-out" }}>
        <div ref={fade.ref} className="absolute inset-0" aria-hidden>
          {slides.map((m, i) => {
            const ex = map.get(m.exerciseId);
            const active = i === fade.idx;
            return (
              <div key={`${m.exerciseId}-${i}`} className="absolute inset-0 transition-opacity duration-[350ms]" style={{ opacity: active ? 1 : 0 }}>
                <img
                  ref={active ? startRef : undefined}
                  src={ex?.imageStart ?? ""}
                  alt=""
                  loading={i === 0 ? "eager" : "lazy"}
                  onLoad={() => {
                    if (active && !ex?.imageBg) sample(`${m.exerciseId}-${i}`);
                  }}
                  className="absolute inset-y-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2 object-contain"
                  style={{ maskImage: mask }}
                />
                {ex?.imagePeak && (
                  <img
                    src={ex.imagePeak}
                    alt=""
                    loading={i === 0 ? "eager" : "lazy"}
                    className="absolute inset-y-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2 object-contain"
                    style={{ opacity: active && fade.showPeak ? 1 : 0, transition: fade.reduced ? "none" : "opacity 200ms ease-in-out", maskImage: mask }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="px-4 pt-4">
        <h2 className="text-[24px] font-extrabold leading-tight tracking-[-0.3px]">{daily.workout.name}</h2>
        <p className="mt-1 text-[14px] font-semibold" style={{ color: "#78716C" }}>{dailyViewerMeta(daily)}</p>
      </div>

      <div className="px-4">
        {warm.length > 0 ? (
          <>
            <SectionLabel left={WARMUP_LABEL} />
            <MoveList moves={warm} map={map} numbered={false} dose={doseText} />
            <SectionLabel left={MAIN_LABEL} right={`${sets} ${sets === 1 ? "set" : "sets"}`} />
          </>
        ) : <div className="h-3" aria-hidden />}
        <MoveList moves={main} map={map} numbered dose={doseText} />
      </div>

      </div>

      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto] gap-2 bg-white px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
        <Button disabled={actions.busy} onClick={start} className="h-[52px] rounded-full text-[16px] font-bold text-white" style={{ background: "#7C3AED" }}>
          <Play className="!size-4" fill="currentColor" aria-hidden /> Start {daily.title} workout
        </Button>
        <Button variant="ghost" disabled={actions.busy} onClick={() => actions.save(daily.workout)} aria-label="Save to My workouts" className="h-[52px] w-[52px] rounded-full" style={{ background: "#F5F2EC", color: "#1C1917" }}>
          <Bookmark className="!size-5" aria-hidden />
        </Button>
      </div>
    </>
  );
}
