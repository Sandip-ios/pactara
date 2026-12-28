import { useEffect } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { quizSetupStep, resumeStepKey } from "@/lib/new-signup";
import { getSignupResume, saveSignupResume } from "@/lib/signup-resume";
import { trackQuiz } from "@/lib/quiz/quiz-analytics";
import { openQuizPlan } from "@/lib/quiz/quiz.functions";
import { detectDevice } from "@/lib/quiz/quiz-visitor";

const KEY = "quiz-open";
export type QuizOpenState = "pending" | "none" | "setup";
export const quizSetupFinished = (qc: QueryClient) => qc.setQueriesData({ queryKey: [KEY] }, { state: "none" });

/**
 * Looks for a plan saved on the public quiz. Almost nobody has one, and for
 * them this is two small reads that change nothing. Someone who does gets it
 * started (once, on the server); an account made in the quiz then goes through
 * the first steps, an existing member stays where they are.
 */
export function useQuizFirstOpen(): QuizOpenState {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const open = useServerFn(openQuizPlan);
  const q = useQuery({
    queryKey: [KEY], staleTime: 5 * 60_000,
    queryFn: async (): Promise<{ state: "none" | "setup" }> => {
      const userId = (await supabase.auth.getSession()).data.session?.user.id;
      if (!userId) return { state: "none" };
      const [waiting, signup] = await Promise.all([
        supabase.from("quiz_plans").select("id").eq("user_id", userId).is("started_at", null).limit(1),
        supabase.from("quiz_signups").select("user_id").eq("user_id", userId).is("setup_done_at", null).limit(1),
      ]);
      if (waiting.error || signup.error) throw new Error("Could not check for a saved plan");
      if (!waiting.data.length && !signup.data.length) return { state: "none" };
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const r = await open({ data: timezone ? { timezone } : {} });
      if (r.started) {
        trackQuiz({ event: "quiz_first_open" }, detectDevice(navigator), r.utm);
        void qc.invalidateQueries({ predicate: (x) => x.queryKey[0] !== KEY });
      }
      if (!r.setup) return { state: "none" };
      const { firstName, adult, username, privacyChosen } = r.setup;
      const resume = getSignupResume();
      const step = quizSetupStep({ adult, username, privacyChosen }, resume?.quiz ? resume.step : undefined);
      saveSignupResume({ ...(resume?.quiz ? resume : {}), step: resumeStepKey(step), firstName, quiz: { adult, username } });
      return { state: "setup" };
    },
  });
  const state = q.isError ? "none" : q.data?.state ?? "pending";
  useEffect(() => { if (state === "setup") void navigate({ to: "/signup", replace: true }); }, [state, navigate]);
  return state;
}
