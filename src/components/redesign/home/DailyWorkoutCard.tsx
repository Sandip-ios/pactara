import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronRight, Dumbbell } from "lucide-react";
import { useExerciseMap } from "@/lib/exercise-library";
import { getDailyWorkoutInputs, setDailyWorkoutFocus } from "@/lib/daily-workout.functions";
import type { DailyInputs } from "@/lib/daily-workout.server";
import { dailyStoryCards, dailyStoryCoverId, dailyStoryMeta, dailyWorkoutSeed, type DailyStoryCard } from "@/lib/daily-workout";
import { DAILY_WORKOUT_COVER_FALLBACK, sampleCoverColor } from "@/lib/daily-workout-cover";
import type { FocusKey } from "@/lib/workout-match";
import { localDay, useUserId } from "../match/useMatchData";
import { newToast } from "../new-toast";
import { DailyWorkoutViewer } from "./DailyWorkoutViewer";

export const DAILY_WORKOUT_ANCHOR = "daily-workout";

/** New Home: a story-style row of today's workouts, today's pick first; a tap opens the full-screen viewer. */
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
  const [openKey, setOpenKey] = useState<string | null>(null);

  const cards = useMemo(() => {
    if (!userId || !inputs.data || !lib?.length) return null;
    return dailyStoryCards({
      setup: inputs.data.setup,
      recent: inputs.data.recent,
      localDate: today,
      seed: dailyWorkoutSeed(userId, today),
      override: inputs.data.override,
      library: lib,
    });
  }, [userId, inputs.data, lib, today]);

  // One drawing per card, not repeated across cards when the workout has another.
  const covers = useMemo(() => {
    const used = new Set<string>();
    const out = new Map<string, string | null>();
    for (const card of cards ?? []) {
      const id = dailyStoryCoverId(card.daily.workout, (e) => !!map.get(e)?.imageStart, used);
      if (id) used.add(id);
      out.set(card.key, id);
    }
    return out;
  }, [cards, map]);

  // A tap on the daily push opens Home here.
  const scrolled = useRef(false);
  const sectionRef = useRef<HTMLElement>(null);
  const ready = !!cards?.length;
  useEffect(() => {
    if (scrolled.current || !ready) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("today") !== "workout") return;
    scrolled.current = true;
    sectionRef.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    q.delete("today");
    const rest = q.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
  }, [ready]);

  const loading = !cards && !inputs.isError;
  if (!loading && (!cards?.length || !userId)) return null;
  const hasSetup = !!inputs.data?.setup;
  const todayFocus = cards?.find((c) => c.isToday)?.focus ?? cards?.[0]?.focus ?? [];

  const pickToday = (focus: FocusKey[]) => {
    const prev = qc.getQueryData<DailyInputs>(key);
    if (prev) qc.setQueryData<DailyInputs>(key, { ...prev, override: focus });
    setFocusFn({ data: { today, focus } }).catch(() => {
      if (prev) qc.setQueryData(key, prev);
      newToast("Couldn't change today's workout. Try again.");
    });
  };

  return (
    <section ref={sectionRef} id={DAILY_WORKOUT_ANCHOR} aria-label="Your workouts today" aria-busy={loading} className="mx-4 mt-3 scroll-mt-4 overflow-hidden rounded-[22px] bg-white pb-4" style={{ color: "#1C1917" }}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 pl-4 pr-2 pt-2">
        <div className="truncate text-[12px] font-extrabold uppercase tracking-[0.8px]" style={{ color: "#6D28D9" }}>Your workouts today</div>
        <button
          type="button"
          disabled={loading}
          onClick={() => void navigate(hasSetup ? { to: "/match", search: { step: "time", focus: todayFocus.join(",") } } : { to: "/match", search: { step: "setup" } })}
          className="flex min-h-11 items-center gap-0.5 px-2 text-[13px] font-bold"
          style={{ color: "#6D28D9" }}
        >
          Match quiz <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>

      {/* Vertical padding leaves room for today's outline inside the scroller. */}
      <div className="flex snap-x snap-mandatory scroll-px-4 gap-[10px] overflow-x-auto px-4 py-[6px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {cards
          ? cards.map((card) => {
              const ex = map.get(covers.get(card.key) ?? "");
              return <StoryCard key={card.key} card={card} image={ex?.imageStart ?? null} imageBg={ex?.imageBg ?? null} onOpen={() => setOpenKey(card.key)} />;
            })
          : Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="w-[104px] shrink-0 animate-pulse" aria-hidden>
                <div className="h-[138px] rounded-[16px]" style={{ background: "#F0EDE9" }} />
                <div className="mt-2 h-[14px] w-16 rounded-full" style={{ background: "#F0EDE9" }} />
                <div className="mt-[9px] h-[11px] w-20 rounded-full" style={{ background: "#F0EDE9" }} />
              </div>
            ))}
      </div>

      {cards && userId && openKey !== null && (
        <DailyWorkoutViewer cards={cards} openKey={openKey} userId={userId} today={today} onOpenKey={setOpenKey} onClose={() => setOpenKey(null)} onPickToday={pickToday} />
      )}
    </section>
  );
}

function StoryCard({ card, image, imageBg, onOpen }: { card: DailyStoryCard; image: string | null; imageBg: string | null; onOpen: () => void }) {
  const [sampled, setSampled] = useState<string | null>(null);
  const meta = dailyStoryMeta(card.daily.workout);
  return (
    <button type="button" onClick={onOpen} aria-label={`${card.isToday ? "Today: " : ""}${card.daily.title}, ${meta}`} className="w-[104px] shrink-0 snap-start text-left">
      <span
        className="relative block h-[138px] overflow-hidden rounded-[16px]"
        style={{ background: imageBg ?? sampled ?? DAILY_WORKOUT_COVER_FALLBACK, ...(card.isToday ? { outline: "2.5px solid #7C3AED", outlineOffset: "2.5px" } : {}) }}
      >
        {image ? (
          <img
            src={image}
            alt=""
            loading={card.isToday ? "eager" : "lazy"}
            onLoad={(e) => {
              if (!imageBg) setSampled(sampleCoverColor(e.currentTarget));
            }}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center" style={{ color: "#7C3AED" }}><Dumbbell size={28} aria-hidden /></span>
        )}
        {card.isToday && (
          <span className="absolute left-1.5 top-1.5 rounded-full px-1.5 py-[2px] text-[10px] font-extrabold leading-[14px] tracking-[0.4px] text-white" style={{ background: "#7C3AED" }}>TODAY</span>
        )}
      </span>
      <span className="mt-2 block truncate text-[14px] font-bold leading-[18px]">{card.daily.title}</span>
      <span className="block truncate text-[12px] leading-4" style={{ color: "#78716C" }}>{meta}</span>
    </button>
  );
}
