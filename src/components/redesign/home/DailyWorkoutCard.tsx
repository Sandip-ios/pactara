import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Bookmark, ChevronRight, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useExerciseMap } from "@/lib/exercise-library";
import { getDailyWorkoutInputs, setDailyWorkoutFocus } from "@/lib/daily-workout.functions";
import type { DailyInputs } from "@/lib/daily-workout.server";
import { DAILY_CHIPS, buildDailyWorkout, dailyMoves, dailyPostWorkout, dailyWorkoutSeed, pickDailyFocus } from "@/lib/daily-workout";
import { FOCUSES, type FocusKey } from "@/lib/workout-match";
import { PostWorkoutCard } from "../post/PostSections";
import { localDay, useUserId } from "../match/useMatchData";
import { useMatchActions } from "../match/MatchDeck";
import { newToast } from "../new-toast";

export const DAILY_WORKOUT_ANCHOR = "daily-workout";
const SLIDE_MS = 2400;
const chipTitle = (k: FocusKey) => FOCUSES.find((f) => f.key === k)?.title ?? k;

/** Cycles through the cover images while on screen; static first image with reduced motion. */
function useCrossfade(count: number) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [idx, setIdx] = useState(0);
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
  const running = visible && !reduced && count > 1;
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setIdx((i) => (i + 1) % count), SLIDE_MS);
    return () => window.clearInterval(t);
  }, [running, count]);
  useEffect(() => setIdx(0), [count]);
  return { ref: setEl, idx: reduced ? 0 : idx % Math.max(count, 1), running, reduced };
}

export function DailyWorkoutCard() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const userId = useUserId();
  const today = localDay();
  const { data: lib, map } = useExerciseMap();
  const inputsFn = useServerFn(getDailyWorkoutInputs);
  const setFocusFn = useServerFn(setDailyWorkoutFocus);
  const key = ["daily-workout", today];
  const inputs = useQuery({ queryKey: key, queryFn: () => inputsFn({ data: { today } }), staleTime: 5 * 60_000 });

  const daily = useMemo(() => {
    if (!userId || !inputs.data || !lib?.length) return null;
    const seed = dailyWorkoutSeed(userId, today);
    const pick = pickDailyFocus({ setup: inputs.data.setup, recent: inputs.data.recent, localDate: today, seed, override: inputs.data.override });
    return buildDailyWorkout({ setup: inputs.data.setup, focus: pick.focus, library: lib, localDate: today, seed });
  }, [userId, inputs.data, lib, today]);

  const focus = daily?.focus ?? [];
  const actions = useMatchActions(userId ?? "", { day: today, focus });
  const moves = daily ? dailyMoves(daily.workout) : [];
  const slides = moves.filter((m) => map.get(m.exerciseId)?.imageStart);
  const fade = useCrossfade(slides.length);
  const current = slides[fade.idx];

  // A tap on the daily push opens Home here.
  const scrolled = useRef(false);
  const sectionRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (scrolled.current || !daily) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("today") !== "workout") return;
    scrolled.current = true;
    sectionRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    q.delete("today");
    const rest = q.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
  }, [daily]);

  if (!daily || !userId) return null;
  const hasSetup = !!inputs.data?.setup;
  const post = dailyPostWorkout(daily.workout, (id) => map.get(id)?.imageStart ?? null);
  const isChip = (k: FocusKey) => focus.length === 1 && focus[0] === k;

  const swap = (k: FocusKey) => {
    if (isChip(k)) return;
    const prev = qc.getQueryData<DailyInputs>(key);
    if (prev) qc.setQueryData<DailyInputs>(key, { ...prev, override: [k] });
    setFocusFn({ data: { today, focus: [k] } }).catch(() => {
      if (prev) qc.setQueryData(key, prev);
      newToast("Couldn't change today's workout. Try again.");
    });
  };

  return (
    <section ref={sectionRef} id={DAILY_WORKOUT_ANCHOR} aria-label="Your workout today" className="mx-4 mt-3 scroll-mt-4 overflow-hidden rounded-[22px] bg-white" style={{ color: "#1C1917" }}>
      <div className="px-4 pt-4">
        <div className="text-[12px] font-extrabold uppercase tracking-[0.8px]" style={{ color: "#6D28D9" }}>Your workout today</div>
        <div className="mt-0.5 text-[13px] font-semibold" style={{ color: "#78716C" }}>Picked for you · {daily.title} · {daily.equipment}</div>
      </div>

      <div className="px-4 pt-3">
        <div ref={fade.ref} className="relative h-[176px] overflow-hidden rounded-[16px]" style={{ background: "#D2EDFB" }} aria-hidden>
          {slides.map((m, i) => (
            <img
              key={`${m.exerciseId}-${i}`}
              src={map.get(m.exerciseId)?.imageStart ?? ""}
              alt=""
              loading={i === 0 ? "eager" : "lazy"}
              className="absolute inset-y-0 left-1/2 h-full w-auto max-w-none -translate-x-1/2 object-contain transition-opacity duration-[350ms]"
              style={{
                opacity: i === fade.idx ? 1 : 0,
                maskImage: "linear-gradient(90deg, transparent 0%, #000 12%, #000 88%, transparent 100%)",
                WebkitMaskImage: "linear-gradient(90deg, transparent 0%, #000 12%, #000 88%, transparent 100%)",
              }}
            />
          ))}
        </div>
        {current && (
          <div className="mt-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="truncate text-[13px] font-bold" style={{ color: "#44403C" }}>
              {fade.idx + 1} of {slides.length} · {current.name}
            </div>
            <div className="flex gap-1" aria-hidden>
              {slides.map((m, i) => (
                <span key={`${m.exerciseId}-seg-${i}`} className="relative h-[3px] w-4 overflow-hidden rounded-full" style={{ background: "#E7E3DE" }}>
                  <span
                    key={i === fade.idx ? `on-${fade.idx}` : "off"}
                    className="absolute inset-y-0 left-0 rounded-full"
                    style={{
                      background: "#7C3AED",
                      width: i < fade.idx || (i === fade.idx && !fade.running) ? "100%" : "0%",
                      ...(i === fade.idx && fade.running ? { animation: `daily-seg ${SLIDE_MS}ms linear forwards` } : {}),
                    }}
                  />
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <PostWorkoutCard workout={post} isMine author={null} postId={`daily-${today}`} />

      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 px-4 pt-3">
        <Button disabled={actions.busy} onClick={() => actions.start(daily.workout)} className="h-12 rounded-full text-[15px] font-bold text-white" style={{ background: "#7C3AED" }}>
          <Play className="!size-4" fill="currentColor" aria-hidden /> Start workout
        </Button>
        <Button variant="ghost" disabled={actions.busy} onClick={() => actions.save(daily.workout)} aria-label="Save to My workouts" className="h-12 w-12 rounded-full" style={{ background: "#F5F2EC", color: "#1C1917" }}>
          <Bookmark className="!size-5" aria-hidden />
        </Button>
      </div>

      <div className="mx-4 mt-4 border-t" style={{ borderColor: "#EFEAE4" }} />
      <div className="pt-3">
        <div className="px-4 text-[14px] font-bold">Training something else today?</div>
        <div className="mt-2 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {DAILY_CHIPS.map((k) => (
            <Button
              key={k}
              variant="ghost"
              aria-pressed={isChip(k)}
              onClick={() => swap(k)}
              className="h-9 shrink-0 rounded-full px-4 text-[14px] font-semibold"
              style={isChip(k) ? { background: "#1C1917", color: "#FFFFFF" } : { background: "#F5F2EE", color: "#1C1917" }}
            >
              {chipTitle(k)}
            </Button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => void navigate(hasSetup ? { to: "/match", search: { step: "time", focus: focus.join(",") } } : { to: "/match", search: { step: "setup" } })}
        className="mt-3 flex min-h-11 w-full items-center justify-between px-4 py-3 text-left text-[14px] font-bold"
        style={{ background: "#EDE7FB", color: "#5B21B6" }}
      >
        <span>{hasSetup ? "See more matches" : "Want it built around you? Take the Workout Match quiz."}</span>
        <ChevronRight className="size-4 shrink-0" aria-hidden />
      </button>
    </section>
  );
}
