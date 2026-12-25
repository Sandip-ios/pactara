import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  GOAL_PHOTO, SLOT_LABEL, buildingLines, buildingPhotos, dietLabel, heroAndNext, isLongTitle, photoUrl, photoX, planCards, tallPhotoX, setupWant, slotPlate, splitCards, whyButton,
  whyHeadline, whyRows, type SetupAnswers, type SetupOptions, type WeekCard,
} from '@/lib/plan-setup-flow';
import type { PlanSetupResult } from '@/lib/plan-setup.server';
import { Screen } from './PlanSetupScreens';

export type SetupDone = Extract<PlanSetupResult, { conflict: null }>;
/** The week as cards from the saved reply; empty when no workouts were set up. */
const resultCards = (result: SetupDone, answers: SetupAnswers, today: string): WeekCard[] => (!result.workout ? [] : result.workout.kind === 'split' ? splitCards(result.workout.week, today) : planCards(result.workout, answers.goal ?? 'beginner', today));
const rise = (i: number): CSSProperties => ({ '--i': i } as CSSProperties);

/* 10 Building: runs the save; stays on the second line until it has succeeded. */
export function BuildingScreen({ answers, options, today, run, onDone }: { answers: SetupAnswers; options: SetupOptions; today: string; run: () => Promise<SetupDone | null>; onDone: (r: SetupDone) => void }) {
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
        await wait(Math.max(0, 2000 - (Date.now() - started)));
        if (!live) return;
        setLine(2);
        await wait(1100);
        if (live) doneRef.current(result);
      } catch (err) {
        console.error('Plan setup save failed', err);
        if (live) setFailed(true);
      }
    })();
    return () => { live = false; timers.forEach(clearTimeout); };
  }, [attempt]);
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

/* 12 Payoff */
export function PayoffScreen({ answers, options, result, today, firstName, button, busy, onNext, onBack, secondary, flash = true }: {
  answers: SetupAnswers; options: SetupOptions; result: SetupDone; today: string; firstName: string;
  /** The main button; null hides it (My week on a day with nothing to start). */
  button: string | null; busy: boolean; onNext: () => void;
  /** My week: a back arrow before the top line, and a text button under the main one. */
  onBack?: () => void; secondary?: { label: string; onClick: () => void }; flash?: boolean;
}) {
  const want = setupWant(answers, options) ?? 'both';
  const goal = answers.goal ?? 'muscle';
  const week = heroAndNext(resultCards(result, answers, today));
  const w = result.workout;
  const meals = result.mealPlan;
  const photo = week?.hero.photo ?? (want === 'meals' ? null : GOAL_PHOTO[goal]);
  const meta = w?.kind === 'split' ? `${w.minutes} min · ${w.equipment}` : w?.kind === 'plan' ? [week?.hero.minutes, w.name].filter(Boolean).join(' · ') : null;
  const plates = meals ? <div className="ps-pay-plates ps-rise" style={rise(5)} role="list" aria-label="Today's meals">
    {meals.today.map((m, i) => <figure key={`${m.slot}-${i}`} role="listitem" title={m.name}><img src={photoUrl(slotPlate(m.slot, answers.diet))} alt="" /><figcaption>{SLOT_LABEL[m.slot]}</figcaption></figure>)}
  </div> : null;
  return <Screen className="ps-pay"
    behind={<>
      <div className="ps-pay-photo" aria-hidden="true">{photo
        ? <img src={photoUrl(photo)} alt="" style={{ objectPosition: `${tallPhotoX(photo)}% 18%` }} />
        : <img src={photoUrl(slotPlate('dinner', answers.diet))} alt="" style={{ objectPosition: '50% 30%' }} />}</div>
      {flash ? <div className="ps-flash" aria-hidden="true" /> : null}
    </>}
    body={<>
      <p className={`ps-pay-top ps-rise${onBack ? ' with-back' : ''}`} style={rise(0)}>
        {onBack ? <button type="button" className="ps-pay-back" aria-label="Back" onClick={onBack}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6" /></svg></button> : null}
        <span>{firstName ? `Here's your plan, ${firstName}` : "Here's your plan"}</span>
      </p>
      <div className="ps-pay-main">
        {week ? <>
          <p className="ps-pay-day ps-rise" style={rise(1)}>{week.hero.label}</p>
          <h1 className={`ps-pay-part ps-rise${isLongTitle(week.hero.title) ? ' long' : ''}`} style={rise(2)}>{week.hero.title}</h1>
          <p className="ps-pay-lines ps-rise" style={rise(3)}>
            {week.hero.muscles ? <b>{week.hero.muscles}</b> : null}
            {week.hero.extras ? <span>{week.hero.extras.replace(/^\+/, 'Plus')}</span> : null}
            {meta ? <span>{meta}</span> : null}
          </p>
        </> : want === 'meals' && meals ? <>
          <p className="ps-pay-day ps-rise" style={rise(1)}>Every day</p>
          <h1 className={`ps-pay-part ps-rise${isLongTitle(dietLabel(answers.diet)) ? ' long' : ''}`} style={rise(2)}>{dietLabel(answers.diet)}</h1>
          <p className="ps-pay-lines ps-rise" style={rise(3)}><span>Seven days of meals, starting today</span></p>
        </> : <>
          <p className="ps-pay-day ps-rise" style={rise(1)}>Your answers are saved</p>
          <h1 className="ps-pay-part long ps-rise" style={rise(2)}>{want === 'meals' ? 'Meals' : 'Workouts'}</h1>
          <p className="ps-pay-lines ps-rise" style={rise(3)}><span>{want === 'meals' ? "We don't have a plan that's safe for everything you avoid yet. You can add your own meals any time." : "We couldn't pick a ready-made plan for you yet. You can choose one in Discover any time."}</span></p>
        </>}
      </div>
      {week ? <div className="ps-pay-row ps-rise" style={rise(4)} role="list" aria-label="The next six days">
        {week.next.map(c => <div key={c.offset} role="listitem" className={`ps-pay-tile${c.rest ? '' : ' work'}`}>
          {c.photo ? <img src={photoUrl(c.photo)} alt="" loading="lazy" style={{ objectPosition: `${photoX(c.photo)}% 30%` }} /> : null}
          <span>{c.label}</span><strong>{c.title}</strong>
        </div>)}
      </div> : null}
      {plates}
      {want !== 'work' && !meals && week ? <p className="ps-pay-note">No meals yet: we don't have a plan that's safe for everything you avoid.</p> : null}
    </>}
    foot={button || secondary ? <>
      {button ? <button type="button" className="ps-primary" disabled={busy} onClick={onNext}>{button}</button> : null}
      {secondary ? <button type="button" className="ps-text" onClick={secondary.onClick}>{secondary.label}</button> : null}
    </> : undefined} />;
}
