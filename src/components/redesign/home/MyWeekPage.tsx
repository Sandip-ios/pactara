import { useEffect, useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";
import { supabase } from "@/integrations/supabase/client";
import { getMyWeek } from "@/lib/my-week.functions";
import { localToday, setupQuestions, type SetupOptions } from "@/lib/plan-setup-flow";
import { writeSetupSaved } from "@/lib/plan-setup-state";
import { useLightStatusBar } from "@/lib/use-light-status-bar";
import { useMatchActions } from "../match/MatchDeck";
import { PayoffScreen } from "../plan-setup/PlanSetupResult";
import "../plan-setup/plan-setup.css";
import { useDailyStories } from "./useDailyStories";
import { useTodayPlan } from "./useTodayPlan";

/** My week: the plan screen from the setup, for today. Start on a training day; Change my plan reopens the setup with their answers. */
export function MyWeekPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const [today] = useState(() => localToday());
  const fetchWeek = useServerFn(getMyWeek);
  const week = useQuery({ queryKey: ["my-week", today], queryFn: () => fetchWeek({ data: { today } }), staleTime: 0 });
  const meals = useMealPlansFlag();
  const todayPlan = useTodayPlan();
  const stories = useDailyStories();
  const card = stories.cards?.find((c) => c.isToday) ?? null;
  const actions = useMatchActions(stories.userId ?? "", { day: today, focus: card?.focus ?? [] });
  const [account, setAccount] = useState<string | null>(null);
  useEffect(() => { void supabase.auth.getSession().then(({ data }) => setAccount(data.session?.user.id ?? "me")); }, []);
  useLightStatusBar();

  const back = () => { if (window.history.length > 1) router.history.back(); else void navigate({ to: "/home", replace: true }); };
  const data = week.data;
  const empty = !!data && !data.result.workout && !data.result.mealPlan;
  // Nothing set up yet: the setup is where a week comes from.
  useEffect(() => { if (empty) void navigate({ to: "/plan-setup", replace: true }); }, [empty, navigate]);

  if (week.isError) {
    return (
      <>
        <div className="ps-backdrop" aria-hidden="true" />
        <div className="ps-root"><div className="ps-screen"><div className="ps-body ps-building">
          <p className="ps-building-line" role="alert">Couldn't load your week.</p>
          <button type="button" className="ps-primary" onClick={() => void week.refetch()}>Try again</button>
          <button type="button" className="ps-text" onClick={back}>Back</button>
        </div></div></div>
      </>
    );
  }
  if (!data || empty) return <div className="ps-backdrop" style={{ zIndex: 60 }} />;

  const options: SetupOptions = { teen: data.teen, mealsOn: meals.enabled || !!data.result.mealPlan };
  const w = data.result.workout;
  const plan = w?.kind === "plan";
  const running = !!todayPlan.activeWorkout;
  const canStart = data.canStart && (plan ? !!todayPlan.plan && todayPlan.plan.status !== "done" && todayPlan.plan.status !== "checked_in" : stories.ready || stories.inputs.isError);
  const start = () => {
    if (running) return void navigate({ to: "/workout/log" });
    if (plan) return void todayPlan.startPlan();
    if (card && stories.userId) actions.start(card.daily.workout);
    else void navigate({ to: "/workout" });
  };
  const change = () => {
    // The setup reopens on its first question with their saved answers filled in.
    const first = setupQuestions(data.answers, options)[0];
    if (account && first) writeSetupSaved(account, { step: first, answers: data.answers });
    void navigate({ to: "/plan-setup" });
  };

  return (
    <>
      <div className="ps-backdrop" aria-hidden="true" />
      <div className="ps-root" data-step="payoff">
        <div className="ps-screen">
          <PayoffScreen
            answers={data.answers}
            options={options}
            result={data.result}
            today={today}
            firstName={data.firstName}
            button={running ? "Resume" : canStart ? "Start" : null}
            busy={actions.busy}
            onNext={start}
            onBack={back}
            secondary={{ label: "Change my plan", onClick: change }}
            flash={false}
          />
        </div>
      </div>
    </>
  );
}
