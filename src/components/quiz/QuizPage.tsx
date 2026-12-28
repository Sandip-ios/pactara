import { Suspense, lazy, startTransition, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { photoUrl } from "@/lib/plan-setup-photo";
import { trackQuiz } from "@/lib/quiz/quiz-analytics";
import { historyStep, savedQuizStep, writeHistory } from "@/lib/quiz/quiz-key";
import { detectDevice, readUtm, type Device, type Utm } from "@/lib/quiz/quiz-visitor";
import { SAVED_KEY } from "@/lib/quiz/quiz-key";
import type { SavedPage } from "@/lib/quiz/quiz-saved-page";
import { QuizLogo } from "./QuizLogo";
import "./quiz.css";

/** start: from the opening. resume: they closed the quiz earlier. history: this entry already shows a question (reload, or back from another page). */
export type QuizEntry = "start" | "resume" | "history";
const loadFlow = () => import("./QuizFlow");
const QuizFlow = lazy(loadFlow);
const QuizSaved = lazy(() => import("./QuizSaved").then((m) => ({ default: m.QuizSaved })));
const hasSavedPage = () => { try { return localStorage.getItem(SAVED_KEY) !== null; } catch { return false; } };
const loadSavedPage = () => import("@/lib/quiz/quiz-saved-page");

/**
 * The public quiz. The opening is all the first download has to draw; the
 * questions, the building moment and the result each come in their own file.
 */
export function QuizPage() {
  const [flow, setFlow] = useState<QuizEntry | null>(null);
  const [savedPage, setSavedPage] = useState<SavedPage | null>(null);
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
    if (here === "saved" || (!here && !saved && hasSavedPage())) {
      void loadSavedPage().then((m) => {
        const page = m.readSavedPage();
        if (!page) { writeHistory("opening", true); return; }
        if (here !== "saved") { writeHistory("opening", true); writeHistory("saved"); }
        startTransition(() => setSavedPage(page));
      }).catch(() => undefined);
      return;
    }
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

  // Back from the saved page is the opening; the finished quiz behind it is gone.
  useEffect(() => {
    if (!savedPage) return;
    const onPop = (e: PopStateEvent) => { if (historyStep(e.state) !== "saved") { writeHistory("opening", true); setSavedPage(null); setFlow(null); } };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [savedPage]);
  // The browser's Forward, from the opening back into the questions.
  useEffect(() => {
    if (flow || savedPage) return;
    const onPop = (e: PopStateEvent) => {
      const at = historyStep(e.state);
      if (at === "saved") void loadSavedPage().then((m) => { const page = m.readSavedPage(); if (page) setSavedPage(page); }).catch(() => undefined);
      else if (at && at !== "opening") show("history");
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [flow, savedPage, show]);

  if (savedPage) {
    return <Suspense fallback={<div className="qz-dark" aria-busy="true" />}>
      <QuizSaved page={savedPage} onAppStore={() => trackQuiz({ event: "quiz_app_store_tapped" }, visitor.current.device, { ...savedPage.utm, ...visitor.current.utm })} />
    </Suspense>;
  }
  if (flow) {
    return <Suspense fallback={<div className="qz-dark" aria-busy="true" />}>
      <QuizFlow entry={flow} device={visitor.current.device} utm={visitor.current.utm} onOpening={() => setFlow(null)} onSaved={(p) => { window.scrollTo(0, 0); setSavedPage(p); }} />
    </Suspense>;
  }
  return <div className="qz-dark"><main className="qz-opening">
    <div className="qz-opening-photo" aria-hidden="true"><img src={photoUrl("hero")} alt="" width={1000} height={1778} fetchPriority="high" /></div>
    <div className="qz-top"><QuizLogo /><Link to="/login" className="qz-signin">Sign in</Link></div>
    <div className="qz-opening-copy">
      <h1>Get a workout and meal plan that fits you</h1>
      <p>Answer a few quick questions and see your first week free. No sign-up needed.</p>
      <button type="button" className="qz-primary white" onClick={() => { void loadSavedPage().then((m) => m.clearSavedPage()).catch(() => undefined); show("start"); }}>Find my plan</button>
    </div>
  </main></div>;
}
