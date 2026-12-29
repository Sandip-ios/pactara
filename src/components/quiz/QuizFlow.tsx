import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { StepProgress } from "@/components/redesign/StepProgress";
import { AvoidScreen, DaysScreen, DietScreen, EquipmentScreen, ExperienceScreen, GoalScreen, RhythmScreen, Title, WantScreen } from "@/components/redesign/plan-setup/PlanSetupScreens";
import { EMPTY_SETUP_ANSWERS, localToday, photoUrl, preloadPhotos, type SetupAnswers } from "@/lib/plan-setup-flow";
import { trackQuiz, type QuizEvent } from "@/lib/quiz/quiz-analytics";
import {
  NAME_MAX, QUIZ_FOOD_SUB, QUIZ_OPTIONS, answersKey, canContinueQuiz, dropOldWeek, weekDate, cleanName, cleanQuizAnswers, isQuizStep, nextQuizStep, quizButton, quizInput, quizPercent, quizQuestions, quizRhythms,
  quizSub, quizTitle, settleStep, stepsUpTo, type QuizQuestion, type QuizSaved, type QuizStep,
} from "@/lib/quiz/quiz-flow";
import { getQuizWeek } from "@/lib/quiz/quiz.functions";
import { historyStep, writeHistory } from "@/lib/quiz/quiz-key";
import { mealPhoto } from "@/lib/quiz/quiz-photos";
import { clearQuiz, newSeed, readQuiz, writeQuiz } from "@/lib/quiz/quiz-state";
import { writeSavedPage, type SavedPage } from "@/lib/quiz/quiz-saved-page";
import type { QuizWeek } from "@/lib/quiz/quiz-types";
import type { Device, Utm } from "@/lib/quiz/quiz-visitor";
import type { QuizEntry } from "./QuizPage";
import type { ResultView } from "./QuizResult";
import "@/components/redesign/plan-setup/plan-setup.css";

const loadBuilding = () => import("@/components/redesign/plan-setup/PlanSetupResult");
const loadResult = () => import("./QuizResult");
const BuildingScreen = lazy(() => loadBuilding().then((m) => ({ default: m.BuildingScreen })));
const QuizResult = lazy(() => loadResult().then((m) => ({ default: m.QuizResult })));
const loadSave = () => import("./QuizSave");
const QuizSave = lazy(() => loadSave().then((m) => ({ default: m.QuizSave })));
const QuizTooYoung = lazy(() => import("./QuizTooYoung").then((m) => ({ default: m.QuizTooYoung })));
const QuizAndroid = lazy(() => import("./QuizAndroid").then((m) => ({ default: m.QuizAndroid })));

const isQuestion = (s: QuizStep): s is QuizQuestion => !["opening", "building", "result", "android", "android-done", "save", "too-young"].includes(s);
const warmPhoto = (src: string) => { const img = new Image(); img.src = src; };
const fresh = (utm: Utm): QuizSaved => ({ step: "name", name: "", answers: EMPTY_SETUP_ANSWERS, seed: newSeed(), utm, result: null });
const FIRST_VIEW: ResultView = { tab: "workouts", open: ["w0", "w0-0-0", "m0", "m0-0"] };

export default function QuizFlow({ entry, device, utm, onOpening, onSaved }: { entry: QuizEntry; device: Device; utm: Utm; onOpening: () => void; onSaved: (p: SavedPage) => void }) {
  const fetchWeek = useServerFn(getQuizWeek);
  const [state, setState] = useState<QuizSaved>(() => {
    const kept = dropOldWeek(readQuiz() ?? fresh(utm), localToday());
    const saved = Object.keys(utm).length ? { ...kept, utm } : kept;
    if (entry === "start") return { ...saved, step: "name" };
    const at = entry === "history" ? historyStep(window.history.state) : saved.step;
    return { ...saved, step: isQuizStep(at) && at !== "opening" ? settleStep(at, saved) : "name" };
  });
  const { step, answers, name, result } = state;
  const now = useRef(state);
  now.current = state;
  const [leaving, setLeaving] = useState(false);
  const [view, setView] = useState<ResultView>(FIRST_VIEW);
  const [email, setEmail] = useState("");
  const swap = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scroll = useRef(0);
  const frame = useRef<HTMLDivElement>(null);
  const [today] = useState(() => localToday());
  const track = useCallback((e: QuizEvent) => trackQuiz(e, device, now.current.utm), [device]);

  /** Set once the plan is saved: ends the quiz and shows the saved page instead. */
  const finish = useRef<(() => void) | null>(null);
  // One history entry per screen, so Back always means the question before.
  const placed = useRef(false);
  useEffect(() => {
    if (placed.current) return;
    placed.current = true;
    if (entry === "start") writeHistory("name");
    else if (entry === "history") writeHistory(now.current.step, true);
    else stepsUpTo(now.current.step, now.current.answers).forEach((s, i) => writeHistory(s, i === 0));
  }, [entry]);
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (finish.current) { finish.current(); return; }
      if (swap.current) clearTimeout(swap.current);
      setLeaving(false);
      const at = historyStep(e.state);
      if (!isQuizStep(at) || at === "opening") {
        writeQuiz({ ...now.current, step: "opening" });
        onOpening();
        return;
      }
      setState((s) => ({ ...s, step: settleStep(at, s) }));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [onOpening]);
  useEffect(() => () => { if (swap.current) clearTimeout(swap.current); }, []);

  useEffect(() => { writeQuiz(state); }, [state]);
  useEffect(() => {
    if (step === "save") track({ event: "quiz_save_page_seen" });
    else if (isQuestion(step)) track({ event: "quiz_question_viewed", props: { question: step } });
    else if (step === "result") {
      const { answers: a, result: r } = now.current;
      if (a.want && r) track({ event: "quiz_result_viewed", props: { path: a.want, workouts: !r.week.workouts ? "none" : r.week.workouts.save.kind === "plan" ? "ready" : "built", meals_found: a.want === "work" ? null : !!r.week.meals } });
    }
  }, [step, track]);
  useEffect(() => {
    const names = step === "name" ? ["strong", "p_pesc", "muscle", "p_classic"] : isQuestion(step) ? preloadPhotos(step, answers, QUIZ_OPTIONS) : [];
    for (const n of names) warmPhoto(photoUrl(n));
    // The files after the last question arrive while it is still being answered.
    if (isQuestion(step) && quizQuestions(answers).indexOf(step) >= 3) { void loadBuilding().catch(() => undefined); void loadResult().catch(() => undefined); }
  }, [step, answers]);
  // Screen readers and keyboards start at the new screen's title; the name field takes focus itself.
  const first = useRef(true);
  useLayoutEffect(() => {
    window.scrollTo(0, step === "result" ? scroll.current : 0);
    if (first.current) { first.current = false; return; }
    if (step === "name") return;
    const title = frame.current?.querySelector<HTMLElement>("h1");
    if (title) { title.tabIndex = -1; title.focus({ preventScroll: true }); }
  }, [step]);

  const go = (next: QuizStep, replace = false) => {
    if (swap.current) clearTimeout(swap.current);
    const move = () => { writeHistory(next, replace); setState((s) => ({ ...s, step: next })); setLeaving(false); };
    if (!isQuestion(step) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { move(); return; }
    setLeaving(true);
    swap.current = setTimeout(move, 200);
  };
  const back = () => window.history.back();
  const set = (patch: Partial<SetupAnswers>) => setState((s) => ({ ...s, answers: cleanQuizAnswers({ ...s.answers, ...patch }) }));
  const forward = (from: QuizQuestion, a: SetupAnswers = answers) => {
    if (!canContinueQuiz(from, { name: now.current.name, answers: a })) return;
    track({ event: "quiz_question_answered", props: { question: from } });
    go(nextQuizStep(from, a));
  };
  const pick = (from: QuizQuestion, patch: Partial<SetupAnswers>, done: boolean) => {
    const a = cleanQuizAnswers({ ...answers, ...patch });
    if (done) forward(from, a); else set(patch);
  };

  const run = async (): Promise<QuizWeek | null> => {
    const s = now.current;
    const key = answersKey(s);
    // The same answers never build a second week: they get the one they already saw.
    if (s.result?.key === key) return s.result.week;
    const input = quizInput(s, s.seed, localToday());
    if (!input) throw new Error("Answers are missing");
    const week = await fetchWeek({ data: input });
    scroll.current = 0;
    setView(FIRST_VIEW);
    setState((x) => ({ ...x, result: { key, week } }));
    if (week.workouts) warmPhoto(photoUrl(week.workouts.photo));
    if (week.meals?.photo) warmPhoto(mealPhoto(week.meals.photo));
    void loadSave().catch(() => undefined);
    // Nothing is "ready" when no meal plan was safe: straight to the page that says so.
    if (!week.workouts && !week.meals) { go("result", true); return null; }
    return week;
  };
  const startOver = () => {
    track({ event: "quiz_started_over" });
    clearQuiz();
    setView(FIRST_VIEW);
    setEmail("");
    scroll.current = 0;
    // Back to the first question's own entry, so Back from there is the opening again.
    const up = stepsUpTo("result", answers).length - 2;
    setState(fresh(state.utm));
    window.history.go(-up);
  };

  if (step === "result" && result) {
    return <div ref={frame}><Suspense fallback={<div className="qz-light" aria-busy="true" />}>
      <QuizResult name={name} answers={answers} week={result.week} device={device} view={view} onView={setView}
        onTab={(tab) => track({ event: "quiz_tab_opened", props: { tab } })}
        onSave={() => { track({ event: "quiz_save_tapped" }); scroll.current = window.scrollY; go("save"); }}
        onAndroid={() => { track({ event: "quiz_android_tapped" }); scroll.current = window.scrollY; go("android"); }}
        // The foods question is always two screens back from a result with meals.
        onChange={() => window.history.go(-2)}
        onStartOver={startOver} />
    </Suspense></div>;
  }
  if (step === "too-young") return <Suspense fallback={<div className="qz-light white" aria-busy="true" />}><QuizTooYoung onBack={back} /></Suspense>;
  if (step === "save" && result) {
    const input = quizInput(state, state.seed, weekDate(result.week) ?? localToday());
    return <div ref={frame}><Suspense fallback={<div className="qz-light white" aria-busy="true" />}>
      {input ? <QuizSave name={name} week={result.week} input={input} utm={state.utm} onBack={back} onTooYoung={() => go("too-young")}
        onAccount={(how) => track({ event: how === "created" ? "quiz_account_created" : "quiz_logged_in" })}
        onSaved={(r, address) => {
          track({ event: "quiz_plan_saved" });
          const page: SavedPage = { name: cleanName(name), email: address, ageNote: r.ageNote, newAccount: r.newAccount, cards: r.cards, utm: state.utm };
          writeSavedPage(page);
          clearQuiz();
          // The saved page takes the first question's place in the browser's history, so Back from it is the opening.
          let done = false;
          finish.current = () => { if (done) return; done = true; writeHistory("saved", true); onSaved(page); };
          window.history.go(-(stepsUpTo("save", answers).length - 2));
          setTimeout(() => finish.current?.(), 600);
        }} /> : null}
    </Suspense></div>;
  }
  if (step === "android" || step === "android-done") {
    return <div ref={frame}><Suspense fallback={<div className="qz-light white" aria-busy="true" />}>
      <QuizAndroid name={name} email={email} source={state.utm.utm_source ?? null} done={step === "android-done"} onEmail={setEmail}
        onSaved={() => { track({ event: "quiz_android_email_saved" }); go("android-done", true); }} onBack={back} />
    </Suspense></div>;
  }

  let screen: ReactNode = null;
  if (isQuestion(step)) {
    const title = quizTitle(step, state);
    const sub = quizSub(step, answers);
    const button = quizButton(step, answers);
    switch (step) {
      case "name": screen = <NameScreen title={title} sub={sub} value={name} button={button} onChange={(v) => setState((s) => ({ ...s, name: v }))} onContinue={() => { setState((s) => ({ ...s, name: cleanName(s.name) })); forward("name"); }} />; break;
      case "want": screen = <WantScreen title={title} value={answers.want} onPick={(want, done) => pick("want", { want }, done)} />; break;
      case "goal": screen = <GoalScreen title={title} value={answers.goal} teen={false} onPick={(goal, done) => pick("goal", { goal }, done)} />; break;
      case "experience": screen = <ExperienceScreen title={title} value={answers.experience} onPick={(experience, done) => pick("experience", { experience }, done)} />; break;
      case "equipment": screen = <EquipmentScreen title={title} sub={sub} value={answers.equipment} button={button} onChange={(equipment) => set({ equipment })} onContinue={() => forward("equipment")} />; break;
      case "days": screen = <DaysScreen title={title} sub={sub} goal={answers.goal ?? "muscle"} value={answers.days} button={button} onChange={(days) => set({ days })} onContinue={() => forward("days")} />; break;
      // `teen` is only the switch that leaves Keto out of the list.
      case "diet": screen = <DietScreen title={title} sub={sub} value={answers.diet} teen button={button} onPick={(diet) => set({ diet })} onContinue={() => forward("diet")} />; break;
      case "avoid": screen = <AvoidScreen title={title} sub={sub} foodSub={QUIZ_FOOD_SUB} avoid={answers.avoid} dislikes={answers.dislikes} button={button} onChange={(avoid, dislikes) => set({ avoid, dislikes })} onContinue={() => forward("avoid")} />; break;
      case "rhythm": screen = <RhythmScreen title={title} value={answers.rhythm} diet={answers.diet} teen options={quizRhythms()} button={button} onPick={(rhythm) => set({ rhythm })} onContinue={() => forward("rhythm")} />; break;
    }
  } else {
    // With no safe meals the last line only promises the workouts.
    const said = answers.want === "both" && result && result.key === answersKey(state) && !result.week.meals ? { ...answers, want: "work" as const } : answers;
    screen = <Suspense fallback={null}><BuildingScreen answers={said} options={QUIZ_OPTIONS} today={today} readyAt={1500} hold={700} run={run} onDone={() => go("result", true)} /></Suspense>;
  }
  return <div className="qz" ref={frame}>
    <div className="ps-backdrop" aria-hidden="true" />
    <main className="ps-root" data-step={step}>
      {isQuestion(step) ? <div className="ps-head"><StepProgress dark percent={quizPercent(step, answers)} onBack={back} label="Quiz progress" /></div> : null}
      <div key={step} className={`ps-screen${leaving ? " leaving" : ""}`}>{screen}</div>
    </main>
  </div>;
}

/** The field and its button sit together at the top, so the keyboard never covers the button. */
function NameScreen({ title, sub, value, button, onChange, onContinue }: { title: string[]; sub: string | null; value: string; button: string; onChange: (v: string) => void; onContinue: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus({ preventScroll: true }); }, []);
  return <div className="ps-body">
    <Title lines={title} sub={sub} />
    <form className="qz-name" onSubmit={(e) => { e.preventDefault(); if (cleanName(value)) { input.current?.blur(); onContinue(); } }}>
      <input ref={input} value={value} onChange={(e) => onChange(e.target.value)} maxLength={NAME_MAX} aria-label="Your first name" name="first-name" type="text"
        autoComplete="given-name" autoCapitalize="words" autoCorrect="off" spellCheck={false} enterKeyHint="next" />
      <button type="submit" className="ps-primary" disabled={!cleanName(value)}>{button}</button>
    </form>
  </div>;
}
