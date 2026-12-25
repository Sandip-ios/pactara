import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Bell, Search } from "lucide-react";
import { EntryTileView, MealTileView, TilesRow, WorkoutTileView } from "@/components/redesign/home/TodayTileViews";
import { TodayWeekLink } from "@/components/redesign/home/HomeTodayTiles";
import { NewTodayCard } from "@/components/redesign/NewTodayCard";
import { newToast } from "@/components/redesign/new-toast";
import type { MealSlot } from "@/lib/meal-plans/types";
import { isNative } from "@/lib/native";
import { localToday } from "@/lib/plan-setup-flow";
import { isTodayDemoState, TODAY_DEMO_STATES, todayDemoAllowed, todayDemoView, type TodayDemoState } from "@/lib/today-demo";

export const Route = createFileRoute("/today-demo")({
  validateSearch: (search: Record<string, unknown>): { state?: string } => (typeof search["state"] === "string" ? { state: search["state"] } : {}),
  head: () => ({ meta: [{ title: "Today sample · Pactara" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: TodayDemo,
});

/** Preview-only sample of Home's Today area: no account, made-up members, nothing saved. Refused on the live site and in the phone app. */
function TodayDemo() {
  const search = Route.useSearch();
  const state: TodayDemoState = isTodayDemoState(search.state) ? search.state : "morning";
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [today] = useState(() => localToday());
  const [live, setLive] = useState<TodayDemoState | null>(null);
  const [eaten, setEaten] = useState<MealSlot[] | undefined>(undefined);
  useEffect(() => { setAllowed(todayDemoAllowed(window.location.hostname, isNative())); }, []);
  // Picking another state starts it fresh.
  useEffect(() => { setLive(null); setEaten(undefined); }, [state]);
  if (allowed === null) return null;
  if (!allowed) return <Navigate to="/" replace />;

  const view = todayDemoView(live ?? state, today, eaten);
  const note = (text: string) => newToast(`In the app: ${text}`);
  const ate = () => {
    const slot = view.meal?.meal?.slot;
    if (!slot || !view.mealData) return;
    const before = view.mealData.eaten;
    setEaten([...before, slot]);
    newToast("Marked as eaten", { undo: () => setEaten(before) });
  };

  return (
    <div className="redesign-step3 fixed inset-0 overflow-y-auto bg-[var(--new-bg)] pb-10 text-[var(--new-ink)]">
      <div className="mx-auto max-w-[440px]">
        <header className="flex items-center justify-between bg-[var(--new-white)] px-5 pb-3 pt-new-top">
          <h1 className="text-[24px] font-extrabold tracking-[-0.5px]"><span className="text-[var(--new-purple-text)]">P</span>actara</h1>
          <div className="flex gap-2" aria-hidden>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--new-control)]"><Search size={20} /></span>
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--new-control)]"><Bell size={20} /></span>
          </div>
        </header>
        <nav aria-label="Sample states" className="flex gap-2 overflow-x-auto bg-[var(--new-white)] px-4 pb-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {TODAY_DEMO_STATES.map((s) => (
            <Link key={s.key} to="/today-demo" search={{ state: s.key }} replace aria-current={s.key === state ? "page" : undefined}
              className="flex h-9 shrink-0 items-center rounded-full px-3.5 text-[14px] font-semibold"
              style={{ background: s.key === state ? "#1C1917" : "#F5F2EE", color: s.key === state ? "#FFFFFF" : "#1C1917" }}>{s.label}</Link>
          ))}
        </nav>

        <div className="mx-3 mt-3 flex h-[52px] items-center gap-3 rounded-[20px] bg-[var(--new-white)] px-3.5 text-[15px] text-[#78716C]" aria-hidden>
          <span className="h-9 w-9 rounded-full bg-[#EDE4FF]" />What's on your mind?
        </div>

        {view.workout || view.meal ? <TodayWeekLink onOpen={() => note("See my week opens the Your week page. Its sample is at /week-demo.")} /> : null}
        <TilesRow layout={view.layout}>
          {view.layout.tiles.map((kind) => {
            if (kind === "entry") return <EntryTileView key="entry" onGo={() => note("this opens the plan setup. Its sample is at /plan-setup-demo.")} />;
            if (kind === "meal") {
              return view.meal ? <MealTileView key="meal" tile={view.meal}
                onAction={(a) => (a === "ate" ? ate() : note(a === "recipe" ? "Recipe opens this meal's recipe." : "See meals opens today in the meal plan."))}
                onTap={() => note("a tap opens today in the meal plan.")} /> : null;
            }
            return view.workout ? <WorkoutTileView key="workout" tile={view.workout}
              onAction={(a) => {
                if (a === "start") return setLive("progress");
                if (a === "resume") return setLive("done");
                note(a === "week" ? "See my week opens the Your week page." : "See workout opens the workout's exercises.");
              }}
              onTap={() => note(view.workout?.tap === "week" ? "a tap opens the Your week page." : view.workout?.tap === "plan" ? "a tap opens the plan." : "a tap opens the workout's moves.")} /> : null;
          })}
        </TilesRow>

        <NewTodayCard
          selection={view.selection}
          crews={view.crews}
          onRetry={() => undefined}
          onOpenCrew={() => note("this opens the crew.")}
          onCheckIn={() => note("Check in opens the camera.")}
          onCheckInAnyway={() => note("Check in anyway opens the camera.")}
          onStartCrew={() => note("Find a crew opens the crew list.")}
        />

        <p className="mx-5 mt-5 text-[13px] leading-snug text-[#78716C]">Sample only: made-up members, nothing is saved. Start, Resume and Ate it change this sample so you can see the next state.</p>
      </div>
    </div>
  );
}
