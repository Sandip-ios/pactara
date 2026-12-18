import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useOpenAtTop } from "@/lib/use-open-at-top";
import { ChevronRight, Play, Plus, Video, X } from "lucide-react";
import { usePlans, useMyPlans } from "@/components/plans/PlanBits";
import { SavedRow, useMyWorkoutsFlow } from "@/components/workout/MyWorkoutsFlow";
import { FONT, W } from "@/components/workout/WorkoutBits";
import { useLiftHistory, useMyWorkouts } from "@/lib/exercise-library";
import { recordQuickPick } from "@/lib/active-workout";
import { plural } from "@/lib/lift-rules";
import { savedWorkoutsView } from "@/lib/workout-index-view";
import { dayForWeek, dayMinutes, movesForWeek, weekNoteFor } from "@/lib/workout-plans";
import { localDateIn } from "@/lib/streak-rules";

export const Route = createFileRoute("/_authenticated/workout/")({
  head: () => ({
    meta: [
      { title: "Check in · Pactara" },
      { name: "description", content: "Check in with a video, start a saved workout, or build a new one." },
      { property: "og:title", content: "Check in · Pactara" },
      { property: "og:description", content: "Check in with a video, start a saved workout, or build a new one." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StartWorkout,
});

function StartWorkout() {
  const scrollRef = useOpenAtTop();
  const navigate = useNavigate();
  const { data: plans } = usePlans();
  const { data: mine } = useMyPlans();
  const { data: workouts } = useMyWorkouts();
  const { data: history } = useLiftHistory();
  const [showAllWorkouts, setShowAllWorkouts] = useState(false);
  const { lib, start, busy, run, editWorkout, startBuild, overlays } = useMyWorkoutsFlow({
    onSaved: () => scrollRef.current?.scrollTo({ top: 0 }),
  });

  const active = mine?.active ?? null;
  const plan = active ? plans?.find((p) => p.slug === active.slug) ?? null : null;
  const day = plan && active ? dayForWeek(plan, active.nextDay, active.currentWeek) : null;
  const moves = plan && day && active ? movesForWeek(day.moves, weekNoteFor(plan, active.currentWeek)?.lighter ?? false) : [];
  const timezone = history?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
  const today = history?.today ?? localDateIn(timezone);
  const saved = savedWorkoutsView(workouts ?? [], showAllWorkouts);

  const close = () => {
    if (window.history.length > 1) window.history.back();
    else navigate({ to: "/home" });
  };

  return (
    <div ref={scrollRef} className="fixed inset-0 overflow-y-auto pb-10" style={{ background: W.bg, color: W.ink, fontFamily: FONT }} data-scroll-root>
      <header className="flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top)+4px)]">
        <h1 className="text-[26px] font-extrabold tracking-[-0.6px]">Check in</h1>
        <button
          type="button"
          aria-label="Close"
          onClick={close}
          className="flex h-11 w-11 items-center justify-center rounded-[22px] bg-white"
          style={{ boxShadow: "0 1px 2px rgba(20,18,24,.06)" }}
        >
          <X size={20} />
        </button>
      </header>
      <div className="flex flex-col gap-[22px] px-4 pt-[18px]">
        {plan && day && active && (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(() => start.startPlan(plan, active))}
            className="flex flex-col gap-3.5 rounded-[20px] p-[18px] text-left text-white"
            style={{ background: W.violetDeep }}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-bold tracking-[0.6px]" style={{ color: "#DDD6FE" }}>
                YOUR PLAN · WEEK {active.currentWeek} · DAY {active.nextDay}
              </span>
              <span className="shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold" style={{ background: "rgba(255,255,255,.16)" }}>
                {plan.name}
              </span>
            </span>
            <span className="flex items-end justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-[22px] font-extrabold leading-tight">{day.title}</span>
                <span className="block text-[14px]" style={{ color: "#EDE9FE" }}>
                  {plural(moves.length, "exercise")} · about {dayMinutes(day, plan)} min
                </span>
              </span>
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-white" style={{ color: W.violetDeep }}>
                <Play size={20} fill="currentColor" />
              </span>
            </span>
          </button>
        )}

        <section className="flex flex-col gap-2.5">
          <h2 className="text-[17px] font-extrabold">With a video</h2>
          <div className="overflow-hidden rounded-[20px] bg-white">
            <button
              type="button"
              onClick={() => {
                recordQuickPick("video");
                navigate({ to: "/check-in" });
              }}
              className="flex min-h-[76px] w-full items-center gap-3 py-3.5 pl-4 pr-3 text-left"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white" style={{ background: "#6D28D9" }} aria-hidden>
                <Video size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-extrabold">Record or pick a video</span>
                <span className="block text-[13px]" style={{ color: W.stone }}>
                  No logging. Counts the same for your streak.
                </span>
              </span>
              <ChevronRight size={20} className="shrink-0" style={{ color: W.muted }} aria-hidden />
            </button>
          </div>
        </section>

        <section className="flex flex-col gap-2.5">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[17px] font-extrabold">With a workout</h2>
            <span className="shrink-0 text-[13px]" style={{ color: W.muted }}>
              Recently used first
            </span>
          </div>
          <div id="saved-workout-list" className="overflow-hidden rounded-[20px] bg-white">
            <button type="button" onClick={startBuild} className="flex min-h-[76px] w-full items-center gap-3 py-3.5 pl-4 pr-3 text-left">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full" style={{ background: "#EDE6FD", color: W.violet }} aria-hidden>
                <Plus size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16px] font-extrabold">Build a workout</span>
                <span className="block text-[13px]" style={{ color: W.stone }}>
                  Pick exercises by muscle. Save it to reuse.
                </span>
              </span>
              <ChevronRight size={20} className="shrink-0" style={{ color: W.muted }} aria-hidden />
            </button>
            {saved.visible.map((wk) => (
              <SavedRow
                key={wk.id}
                workout={wk}
                lib={lib}
                today={today}
                timezone={timezone}
                first={false}
                disabled={busy}
                onEdit={() => editWorkout(wk)}
                onStart={() => run(() => start.startSaved(wk))}
              />
            ))}
          </div>
          {saved.showToggle && saved.toggleLabel && (
            <button
              type="button"
              aria-expanded={showAllWorkouts}
              aria-controls="saved-workout-list"
              onClick={() => setShowAllWorkouts((current) => !current)}
              className="min-h-12 w-full rounded-[12px] px-4 text-[15px] font-bold"
              style={{ background: "#E7E4DF", color: W.ink }}
            >
              {saved.toggleLabel}
            </button>
          )}
        </section>
      </div>

      {overlays}
    </div>
  );
}
