import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ChangePlanSheet } from "@/components/redesign/week/ChangePlanSheet";
import { WeekScreen, type WeekHandlers } from "@/components/redesign/week/WeekViews";
import { newToast } from "@/components/redesign/new-toast";
import { isNative } from "@/lib/native";
import { localToday, type SetupAnswers } from "@/lib/plan-setup-flow";
import { isWeekDemoState, WEEK_DEMO_STATES, weekDemo, weekDemoAllowed, type WeekDemoState } from "@/lib/week-demo";
import { afterStop, CHANGE_SHEET, defaultOpenDay, weekNav } from "@/lib/week-plan";
import { weekDayViews, weekHeader } from "@/lib/week-view";

export const Route = createFileRoute("/week-demo")({
  validateSearch: (search: Record<string, unknown>): { state?: string } => (typeof search["state"] === "string" ? { state: search["state"] } : {}),
  head: () => ({ meta: [{ title: "Your week sample · Pactara" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: WeekDemo,
});

/** Preview-only sample of the Your week page: no account, made-up members, nothing saved. Refused on the live site and in the phone app. */
function WeekDemo() {
  const search = Route.useSearch();
  const state: WeekDemoState = isWeekDemoState(search.state) ? search.state : "training";
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [realToday] = useState(() => localToday());
  const [week, setWeek] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null | undefined>(undefined);
  const [eaten, setEaten] = useState<Set<string> | undefined>(undefined);
  const [running, setRunning] = useState(false);
  const [trained, setTrained] = useState(false);
  const [stopped, setStopped] = useState({ workouts: false, meals: false });
  const [answers, setAnswers] = useState<SetupAnswers | null>(null);
  const [changing, setChanging] = useState(false);
  useEffect(() => { setAllowed(weekDemoAllowed(window.location.hostname, isNative())); }, []);
  // Picking another state starts it fresh.
  useEffect(() => { setWeek(null); setOpen(undefined); setEaten(undefined); setRunning(false); setTrained(false); setStopped({ workouts: false, meals: false }); setAnswers(null); setChanging(false); }, [state]);

  const demo = useMemo(() => weekDemo(state, realToday, { week, ...(eaten ? { eaten } : {}), trained, stopped, answers }), [state, realToday, week, eaten, trained, stopped, answers]);
  if (allowed === null) return null;
  if (!allowed) return <Navigate to="/" replace />;

  const { data, today } = demo;
  const gone = !data.workouts && !data.hasMeals;
  const views = weekDayViews(data, { running, build: demo.build });
  const shownOpen = open === undefined ? defaultOpenDay(data.weekStart, today) : open;
  const nav = weekNav(data.weekStart, demo.limits);
  const note = (text: string) => newToast(`In the app: ${text}`);
  const handlers: WeekHandlers = {
    // Start, then Resume, then done: the sample moves on so every state can be seen.
    onStart: () => setRunning(true),
    onResume: () => { setRunning(false); setTrained(true); },
    onView: () => note("this opens the full workout view."),
    onExercise: () => note("this opens the exercise's how-to page."),
    onMeal: (_day, meal) => {
      const next = new Set(eaten ?? views.flatMap((d) => d.meals).filter((m) => m.eaten).map((m) => m.key));
      if (next.has(meal.key)) next.delete(meal.key); else next.add(meal.key);
      setEaten(next);
      newToast("In the app this opens the recipe with Mark as eaten. Here a tap ticks it.");
    },
    onTrain: () => setRunning(true),
  };

  const chips = (
    <nav aria-label="Sample states" className="-mx-4 mb-1 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {WEEK_DEMO_STATES.map((s) => (
        <Link key={s.key} to="/week-demo" search={{ state: s.key }} replace aria-current={s.key === state ? "page" : undefined}
          className="flex h-11 shrink-0 items-center rounded-full px-3.5 text-[14px] font-semibold"
          style={{ background: s.key === state ? "#1C1917" : "#F5F2EE", color: s.key === state ? "#FFFFFF" : "#1C1917" }}>{s.label}</Link>
      ))}
    </nav>
  );

  return (
    <div className="redesign-step3">
      {gone ? (
        <div className="fixed inset-0 overflow-y-auto bg-[#F5F2EE] px-4 pt-new-top text-[#1C1917]">
          <div className="mx-auto max-w-[440px]">
            {chips}
            <p className="mt-6 rounded-[22px] bg-white p-5 text-[15px] leading-snug">Both are stopped. In the app this goes to Home, which shows the "Plan your workouts and meals" tile. Pick a state above to start again.</p>
          </div>
        </div>
      ) : (
        <WeekScreen
          top={chips}
          header={weekHeader(data)}
          days={views}
          open={shownOpen}
          prev={nav.prev}
          next={nav.next}
          onOpen={setOpen}
          onBack={() => note("Back returns to where you came from.")}
          onChangePlan={() => setChanging(true)}
          onWeek={(w) => { setWeek(w); setOpen(undefined); }}
          onRetry={() => undefined}
          handlers={handlers}
        />
      )}
      <ChangePlanSheet
        open={changing && !gone}
        onOpenChange={setChanging}
        answers={demo.answers}
        options={{ teen: false, mealsOn: true }}
        workouts={data.workouts}
        hasMeals={data.hasMeals}
        today={today}
        save={() => Promise.resolve({ conflict: null, workout: null, mealPlan: null })}
        reschedule={() => Promise.resolve()}
        stop={() => Promise.resolve()}
        onStartOver={() => note("Start over opens the full setup from its first question. Its sample is at /plan-setup-demo.")}
        onSaved={(a, part) => {
          // The sample keeps the edited answers so the sheet and the week show the change.
          setAnswers(part === "work" ? { ...demo.answers, goal: a.goal, experience: a.experience, equipment: a.equipment, days: a.days, split: a.split } : { ...demo.answers, diet: a.diet, avoid: a.avoid, dislikes: a.dislikes, rhythm: a.rhythm });
          newToast(CHANGE_SHEET.updated);
        }}
        onStopped={(kind) => {
          const has = { workouts: !!data.workouts, meals: data.hasMeals };
          setStopped((s) => ({ ...s, [kind]: true }));
          if (afterStop(kind, has) === "home") note("with both stopped you land on Home.");
        }}
      />
    </div>
  );
}
