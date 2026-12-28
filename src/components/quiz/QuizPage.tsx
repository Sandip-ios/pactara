import { Suspense, lazy, startTransition, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { photoUrl } from "@/lib/plan-setup-photo";
import { trackQuiz } from "@/lib/quiz/quiz-analytics";
import { historyStep, savedQuizStep, writeHistory } from "@/lib/quiz/quiz-key";
import { detectDevice, readUtm, type Device, type Utm } from "@/lib/quiz/quiz-visitor";
import { QuizLogo } from "./QuizLogo";
import "./quiz.css";

/** start: from the opening. resume: they closed the quiz earlier. history: this entry already shows a question (reload, or back from another page). */
export type QuizEntry = "start" | "resume" | "history";
const loadFlow = () => import("./QuizFlow");
const QuizFlow = lazy(loadFlow);

/**
 * The public quiz. The opening is all the first download has to draw; the
 * questions, the building moment and the result each come in their own file.
 */
export function QuizPage() {
  const [flow, setFlow] = useState<QuizEntry | null>(null);
  const visitor = useRef<{ device: Device; utm: Utm }>({ device: "unknown", utm: {} });
  const opened = useRef(false);
  // A transition keeps the opening on screen while the next file arrives.
  const show = useCallback((entry: QuizEntry) => startTransition(() => setFlow(entry)), []);

  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    visitor.current = { device: detectDevice(navigator), utm: readUtm(window.location.search) };
    trackQuiz({ event: "quiz_opened" }, visitor.current.device, visitor.current.utm);
    const here = historyStep(window.history.state);
    const saved = savedQuizStep();
    if (here && here !== "opening") show("history");
    else if (!here && saved && saved !== "opening") show("resume");
    else {
      writeHistory("opening", true);
      const warm = () => void loadFlow().catch(() => undefined);
      if (document.readyState === "complete") warm();
      else window.addEventListener("load", warm, { once: true });
    }
  }, [show]);

  // Nothing tapped here may be recorded with its text: the buttons are the answers.
  useEffect(() => {
    document.body.classList.add("ph-no-capture");
    return () => document.body.classList.remove("ph-no-capture");
  }, []);

  // The browser's Forward, from the opening back into the questions.
  useEffect(() => {
    if (flow) return;
    const onPop = (e: PopStateEvent) => { const at = historyStep(e.state); if (at && at !== "opening") show("history"); };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [flow, show]);

  if (flow) {
    return <Suspense fallback={<div className="qz-dark" aria-busy="true" />}>
      <QuizFlow entry={flow} device={visitor.current.device} utm={visitor.current.utm} onOpening={() => setFlow(null)} />
    </Suspense>;
  }
  return <div className="qz-dark"><main className="qz-opening">
    <div className="qz-opening-photo" aria-hidden="true"><img src={photoUrl("hero")} alt="" width={1000} height={1778} fetchPriority="high" /></div>
    <div className="qz-top"><QuizLogo /><Link to="/login" className="qz-signin">Sign in</Link></div>
    <div className="qz-opening-copy">
      <h1>Get a workout and meal plan that fits you</h1>
      <p>Answer a few quick questions and see your first week free. No sign-up needed.</p>
      <button type="button" className="qz-primary white" onClick={() => show("start")}>Find my plan</button>
    </div>
  </main></div>;
}
