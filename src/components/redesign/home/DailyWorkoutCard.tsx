import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronRight, Dumbbell } from "lucide-react";
import { dailyStoryMeta, type DailyStoryCard } from "@/lib/daily-workout";
import { isPactaraArt } from "@/lib/pactara-art";
import { DAILY_WORKOUT_COVER_FALLBACK, sampleCoverColor } from "@/lib/daily-workout-cover";
import { DailyWorkoutViewer } from "./DailyWorkoutViewer";
import { useDailyStories } from "./useDailyStories";

export const DAILY_WORKOUT_ANCHOR = "daily-workout";

/** New Home: a story-style row of today's workouts, today's pick first; a tap opens the full-screen viewer. */
export function DailyWorkoutCard() {
  const navigate = useNavigate();
  const { cards, covers, map, userId, inputs, today, pickToday } = useDailyStories();
  const [openKey, setOpenKey] = useState<string | null>(null);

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

  return (
    <section ref={sectionRef} id={DAILY_WORKOUT_ANCHOR} aria-label="Your workouts today" aria-busy={loading} className="mx-3 mt-3 scroll-mt-4 overflow-hidden rounded-[22px] bg-white pb-4" style={{ color: "#1C1917" }}>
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
            className={`absolute inset-0 h-full w-full ${isPactaraArt(image) ? "object-contain" : "object-cover"}`}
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
