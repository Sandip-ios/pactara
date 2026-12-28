import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  GOAL_PHOTO, buildingLines, buildingPhotos, heroAndNext, photoUrl, photoX, planCards, setupWant, splitCards, whyButton,
  whyHeadline, whyRows, type SetupAnswers, type SetupOptions, type WeekCard,
} from '@/lib/plan-setup-flow';
import type { PlanSetupResult } from '@/lib/plan-setup.server';
import { payoffTitle, type PayoffNote } from '@/lib/setup-week';
import type { WeekDayView } from '@/lib/week-view';
import { WeekDays, WeekSkeleton } from '../week/WeekViews';
import { Screen } from './PlanSetupScreens';

export type SetupDone = Extract<PlanSetupResult, { conflict: null }>;
/** The week as cards from the saved reply; empty when no workouts were set up. */
const resultCards = (result: SetupDone, answers: SetupAnswers, today: string): WeekCard[] => (!result.workout ? [] : result.workout.kind === 'split' ? splitCards(result.workout.week, today) : planCards(result.workout, answers.goal ?? 'beginner', today));
const rise = (i: number): CSSProperties => ({ '--i': i } as CSSProperties);

/* 10 Building: runs the save; stays on the second line until it has succeeded. */
export function BuildingScreen<T = SetupDone>({ answers, options, today, run, onDone, readyAt = 2000, hold = 1100 }: {
  answers: SetupAnswers; options: SetupOptions; today: string; run: () => Promise<T | null>; onDone: (r: T) => void;
  /** When the last line may show at the earliest, and how long it stays (ms). */
  readyAt?: number; hold?: number;
}) {
  const lines = buildingLines(answers, options);
  const photos = buildingPhotos(answers, options, today);
  // One picture for the whole week (the easy goals): the strips are slices of it.
  const onePhoto = new Set(photos).size === 1;
  const [line, setLine] = useState(0);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const runRef = useRef(run);
  runRef.current = run;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  useEffect(() => {
    let live = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const wait = (ms: number) => new Promise<void>(r => { timers.push(setTimeout(r, ms)); });
    setLine(0); setFailed(false);
    const started = Date.now();
    timers.push(setTimeout(() => { if (live) setLine(1); }, 1000));
    void (async () => {
      try {
        const result = await runRef.current();
        // null: the member backed out of switching plans; the flow has already moved on.
        if (!live || !result) return;
        await wait(Math.max(0, readyAt - (Date.now() - started)));
        if (!live) return;
        setLine(2);
        await wait(hold);
        if (live) doneRef.current(result);
      } catch (err) {
        console.error('Plan setup save failed', err);
        if (live) setFailed(true);
      }
    })();
    return () => { live = false; timers.forEach(clearTimeout); };
  }, [attempt, readyAt, hold]);
  return <div className="ps-body ps-building">
    <div className={`ps-strips${onePhoto ? ' slices' : ''}`} aria-hidden="true">{photos.map((p, i) => <div key={i} className="ps-strip" style={rise(i)}>
      <img src={photoUrl(p)} alt="" style={onePhoto ? { left: `calc(${i} * (-100% - 6px))`, objectPosition: `${photoX(p) - 6}% 30%` } : { objectPosition: `${photoX(p)}% 50%` }} />
    </div>)}</div>
    {failed
      ? <><p className="ps-building-line" role="alert">That didn't go through.</p><button type="button" className="ps-primary" onClick={() => setAttempt(n => n + 1)}>Try again</button></>
      : <p key={line} className="ps-building-line" role="status">{lines[line]}</p>}
  </div>;
}

/* 11 Why */
export function WhyScreen({ answers, options, result, today, onNext }: { answers: SetupAnswers; options: SetupOptions; result: SetupDone; today: string; onNext: () => void }) {
  const want = setupWant(answers, options) ?? 'both';
  const goal = answers.goal ?? 'muscle';
  const first = heroAndNext(resultCards(result, answers, today))?.hero;
  const rows = whyRows(answers, options, { mealPlan: result.mealPlan ? { avoidsAll: result.mealPlan.avoidsAll } : null }, first?.photo ?? GOAL_PHOTO[goal]);
  const photo = GOAL_PHOTO[goal];
  return <Screen className="ps-why"
    behind={<div className="ps-why-photo" aria-hidden="true"><img src={photoUrl(photo)} alt="" style={{ objectPosition: `${photoX(photo)}% 20%` }} /></div>}
    body={<>
      <div className="ps-why-spacer" />
      <p className="ps-eyebrow ps-rise" style={rise(0)}>Why this works for you</p>
      <h1 className="ps-rise" style={rise(1)}>{whyHeadline(goal)}</h1>
      <ul className="ps-why-rows">{rows.map((r, i) => <li key={r.key} className="ps-rise" style={rise(i + 2)}>
        <img src={photoUrl(r.photo)} alt="" style={{ objectPosition: `${photoX(r.photo)}% 30%` }} />
        <div><strong>{r.title}</strong><span>{r.text}</span></div>
      </li>)}</ul>
    </>}
    foot={<button type="button" className="ps-primary ps-rise" style={rise(5)} onClick={onNext}>{whyButton(want)}</button>} />;
}

/* 12 Payoff: the seven days from today, drawn with the Your week page's own day cards. */

/** What the flow hands whoever loads the week for the last screen. It is mounted as soon as the save succeeds, so the week loads while Building and Why show. */
export type PayoffHostProps = {
  result: SetupDone; answers: SetupAnswers; options: SetupOptions; today: string; firstName: string;
  /** False while the screens before it still show: load, draw nothing. */
  shown: boolean;
  button: string; busy: boolean; onNext: () => void;
};

/**
 * View only: nothing on it opens, starts or leads anywhere, so nobody leaves the
 * setup before the button. The button never waits for the days.
 */
export function PayoffScreen({ firstName, line, notes, days, open, button, busy, onNext, top }: {
  firstName: string; line: string; notes: PayoffNote[];
  /** Null while the week loads: the week page's skeleton shows under the header. */
  days: WeekDayView[] | null;
  open: string | null;
  button: string; busy: boolean; onNext: () => void;
  /** Above the title (the sample's chips). */
  top?: ReactNode;
}) {
  return <>
    <div className="wk-root wk-view" data-scroll-root>
      <div className="wk-wrap">
        <header className="wk-setup-head pt-new-top">
          {top}
          <h1 className="wk-rise">{payoffTitle(firstName)}</h1>
          <p className="wk-rise" style={rise(1)}>{line}</p>
        </header>
        <main>
          {notes.length ? <div className="wk-notes">{notes.map((n, i) => <section key={n.key} className="wk-note wk-rise" style={rise(i + 2)}>
            {n.eyebrow && n.eyebrow !== line ? <small>{n.eyebrow}</small> : null}
            {n.title ? <h2>{n.title}</h2> : null}
            <p>{n.text}</p>
          </section>)}</div> : null}
          {days === null ? <WeekSkeleton /> : days.length ? <WeekDays days={days} open={open} rise onOpen={() => undefined} handlers={null} /> : null}
        </main>
      </div>
    </div>
    <footer className="wk-foot"><button type="button" disabled={busy} onClick={onNext}>{button}</button></footer>
  </>;
}
