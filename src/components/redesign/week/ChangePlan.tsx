import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMealPlansFlag } from "@/hooks/use-meal-plans";
import { supabase } from "@/integrations/supabase/client";
import { endMyMealPlan } from "@/lib/meal-plans/meal-plan-page.functions";
import { rescheduleMyPlan, stopMyWorkouts } from "@/lib/my-week.functions";
import type { MyWeek } from "@/lib/my-week.server";
import { setupQuestions, type SetupOptions } from "@/lib/plan-setup-flow";
import { savePlanSetup } from "@/lib/plan-setup.functions";
import { forgetExploreMeals } from "@/lib/explore/explore-cache";
import { writeSetupSaved } from "@/lib/plan-setup-state";
import { afterStop, CHANGE_SHEET } from "@/lib/week-plan";
import { newToast } from "../new-toast";
import { ChangePlanSheet } from "./ChangePlanSheet";

/** Change plan on the real page: saves through the plan setup's own save, stops through the existing end actions. */
export function ChangePlan({ open, onOpenChange, week, today, onChanged, onGone }: {
  open: boolean; onOpenChange: (open: boolean) => void; week: MyWeek; today: string;
  /** Something was saved or stopped and there is still a week to show. */
  onChanged: () => void;
  /** Both workouts and meals are stopped. */
  onGone: () => void;
}) {
  const navigate = useNavigate();
  const save = useServerFn(savePlanSetup);
  const queryClient = useQueryClient();
  const stopWorkouts = useServerFn(stopMyWorkouts);
  const reschedule = useServerFn(rescheduleMyPlan);
  const endMeals = useServerFn(endMyMealPlan);
  const meals = useMealPlansFlag();
  const [account, setAccount] = useState<string | null>(null);
  useEffect(() => { void supabase.auth.getSession().then(({ data }) => setAccount(data.session?.user.id ?? "me")); }, []);
  const options: SetupOptions = { teen: week.teen, mealsOn: meals.enabled || week.hasMeals };
  const has = { workouts: !!week.workouts, meals: week.hasMeals };

  return (
    <ChangePlanSheet
      open={open}
      onOpenChange={onOpenChange}
      answers={week.answers}
      options={options}
      workouts={week.workouts}
      hasMeals={week.hasMeals}
      today={today}
      // New Discover filtered its meals for the old answers.
      save={(input) => save({ data: input }).finally(() => forgetExploreMeals(queryClient))}
      reschedule={(days) => reschedule({ data: { days } })}
      stop={(kind) => (kind === "workouts" ? stopWorkouts() : week.mealPlan ? endMeals({ data: { slug: week.mealPlan.slug } }) : Promise.resolve())}
      onStartOver={() => {
        // The full setup reopens on its first question with their saved answers filled in.
        const first = setupQuestions(week.answers, options)[0];
        if (account && first) writeSetupSaved(account, { step: first, answers: week.answers });
        void navigate({ to: "/plan-setup" });
      }}
      onSaved={() => { onChanged(); newToast(CHANGE_SHEET.updated); }}
      onStopped={(kind) => { onChanged(); if (afterStop(kind, has) === "home") onGone(); }}
    />
  );
}
