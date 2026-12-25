import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import {
  EMPTY_SETUP_ANSWERS, SIGNUP_PLAN_RANGE, canContinueSetup, chosenSplit, cleanSetupAnswers, nextSetupStep, payoffButton, photoUrl, preloadPhotos, previousSetupStep,
  setupButton, setupFunnelProps, setupProgressPercent, setupQuestions, setupSaveInput, setupSub, setupTitle,
  type SetupAnswers, type SetupEntry, type SetupOptions, type SetupSaveInput, type SetupStep,
} from '@/lib/plan-setup-flow';
import type { PlanSetupResult } from '@/lib/plan-setup.server';
import { clearSetupSaved, readSetupSaved, writeSetupSaved } from '@/lib/plan-setup-state';
import { trackPlanSetup } from '@/lib/workout-analytics';
import { NewConfirm } from '../NewConfirm';
import { StepProgress } from '../StepProgress';
import { AvoidScreen, DaysScreen, DietScreen, EquipmentScreen, ExperienceScreen, GoalScreen, HandoffScreen, RhythmScreen, SplitScreen, WantScreen } from './PlanSetupScreens';
import { BuildingScreen, PayoffScreen, WhyScreen, type SetupDone } from './PlanSetupResult';
import './plan-setup.css';

/** The member's local date, yyyy-mm-dd. */
export function localToday(now = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Light status bar icons while a dark screen is up (phone app only). */
export function useLightStatusBar() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void import('@capacitor/status-bar').then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Dark })).catch(() => {});
    return () => { void import('@capacitor/status-bar').then(({ StatusBar, Style }) => StatusBar.setStyle({ style: Style.Light })).catch(() => {}); };
  }, []);
}

export type PlanSetupFlowProps = {
  /** 'signup' starts with the handoff screen on the signup bar; 'page' starts at the first question. */
  entry: SetupEntry;
  /** Storage key for resume: the account id. */
  account: string;
  firstName: string;
  avatarUrl: string | null;
  options: SetupOptions;
  /** The last button goes to the feed instead of the crew step. */
  toFeed: boolean;
  /** Where the big profile photo sat on the photo step, for the handoff transition. */
  fromRect?: DOMRect | null;
  /** The sample flow: nothing is tracked. */
  sample?: boolean;
  save: (input: SetupSaveInput) => Promise<PlanSetupResult>;
  /** "Skip for now" on the handoff. */
  onSkip: () => void;
  /** The last button, after everything is saved. */
  onFinish: () => void | Promise<void>;
  /** Back on the first question when there is no handoff screen. */
  onExit?: () => void;
};

export function PlanSetupFlow({ entry, account, firstName, avatarUrl, options, toFeed, fromRect = null, sample = false, save, onSkip, onFinish, onExit }: PlanSetupFlowProps) {
  const hasHandoff = entry === 'signup';
  const [today] = useState(() => localToday());
  const [state, setState] = useState<{ step: SetupStep; answers: SetupAnswers; resumed: boolean }>(() => {
    const saved = typeof window === 'undefined' ? null : readSetupSaved(account, options);
    const first = hasHandoff ? 'handoff' as const : setupQuestions(EMPTY_SETUP_ANSWERS, options)[0]!;
    if (!saved) return { step: first, answers: EMPTY_SETUP_ANSWERS, resumed: false };
    return { step: saved.step === 'handoff' && !hasHandoff ? first : saved.step, answers: saved.answers, resumed: true };
  });
  const { step, answers } = state;
  const [leaving, setLeaving] = useState(false);
  const [result, setResult] = useState<SetupDone | null>(null);
  const [conflict, setConflict] = useState<{ planName: string; resolve: (replace: boolean) => void } | null>(null);
  const [busy, setBusy] = useState(false);
  const swap = useRef<ReturnType<typeof setTimeout> | null>(null);
  useLightStatusBar();
  useEffect(() => () => { if (swap.current) clearTimeout(swap.current); }, []);

  const track = useCallback((event: Parameters<typeof trackPlanSetup>[0], at: SetupStep) => { if (!sample) trackPlanSetup(event, setupFunnelProps(at, entry)); }, [sample, entry]);
  // Answers stay on the device per account; the reply-dependent screens reopen on the last question.
  useEffect(() => { writeSetupSaved(account, { step, answers }); }, [account, step, answers]);
  useEffect(() => { track('plan_setup_step_viewed', step); }, [step, track]);
  useEffect(() => {
    for (const name of preloadPhotos(step, answers, options)) { const img = new Image(); img.src = photoUrl(name); }
  }, [step, answers, options]);

  const go = (next: SetupStep) => {
    if (swap.current) clearTimeout(swap.current);
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) { setState(s => ({ ...s, step: next })); return; }
    setLeaving(true);
    swap.current = setTimeout(() => { setState(s => ({ ...s, step: next })); setLeaving(false); }, 200);
  };
  const set = (patch: Partial<SetupAnswers>) => setState(s => ({ ...s, answers: cleanSetupAnswers({ ...s.answers, ...patch }, options) }));
  const forward = (from: SetupStep = step, a: SetupAnswers = answers) => { if (canContinueSetup(from, a, options)) go(nextSetupStep(from, a, options)); };
  const pick = (patch: Partial<SetupAnswers>, done: boolean) => {
    if (!done) { set(patch); return; }
    forward(step, cleanSetupAnswers({ ...answers, ...patch }, options));
  };
  const prev = previousSetupStep(step, answers, options, hasHandoff);
  const back = step === 'handoff' || step === 'building' || step === 'why' || step === 'payoff' ? undefined
    : prev ? () => go(prev) : onExit;

  const runSave = async (): Promise<SetupDone | null> => {
    const input = setupSaveInput(answers, options, today);
    if (!input) throw new Error('Answers are missing');
    let reply = await save(input);
    if (reply.conflict) {
      // The app's switch-plan question, then the same save with the plan ended.
      const planName = reply.planName;
      const replace = await new Promise<boolean>(resolve => setConflict({ planName, resolve }));
      setConflict(null);
      if (!replace) { go(setupQuestions(answers, options).at(-1)!); return null; }
      reply = await save({ ...input, replacePlan: true });
      if (reply.conflict) throw new Error('Could not switch plans');
    }
    return reply;
  };
  const finish = async () => {
    if (busy) return;
    setBusy(true);
    track('plan_setup_finished', 'payoff');
    clearSetupSaved(account);
    try { await onFinish(); } finally { setBusy(false); }
  };
  const skip = () => { track('plan_setup_skipped', step); clearSetupSaved(account); onSkip(); };

  const title = setupTitle(step, answers, options);
  const sub = setupSub(step, answers);
  const button = setupButton(step, answers, options) ?? 'Continue';
  const showHead = step !== 'building' && step !== 'why' && step !== 'payoff';
  const percent = setupProgressPercent(step, answers, options, hasHandoff ? SIGNUP_PLAN_RANGE : [0, 100]);

  let screen: React.ReactNode = null;
  switch (step) {
    case 'handoff': screen = <HandoffScreen avatarUrl={avatarUrl} fromRect={state.resumed ? null : fromRect} onGo={() => go(nextSetupStep('handoff', answers, options))} onSkip={skip} />; break;
    case 'want': screen = <WantScreen title={title} value={answers.want} onPick={(want, done) => pick({ want }, done)} />; break;
    case 'goal': screen = <GoalScreen title={title} value={answers.goal} teen={options.teen} onPick={(goal, done) => pick({ goal }, done)} />; break;
    case 'experience': screen = <ExperienceScreen title={title} value={answers.experience} onPick={(experience, done) => pick({ experience }, done)} />; break;
    case 'equipment': screen = <EquipmentScreen title={title} sub={sub} value={answers.equipment} button={button} onChange={equipment => set({ equipment })} onContinue={() => forward()} />; break;
    case 'days': screen = <DaysScreen title={title} sub={sub} goal={answers.goal ?? 'muscle'} value={answers.days} button={button} onChange={days => set({ days })} onContinue={() => forward()} />; break;
    case 'split': screen = <SplitScreen title={title} sub={sub} answers={answers} today={today} button={button} onPick={split => set({ split })} onContinue={() => { const split = chosenSplit(answers); if (split) pick({ split }, true); }} />; break;
    case 'diet': screen = <DietScreen title={title} sub={sub} value={answers.diet} teen={options.teen} button={button} onPick={diet => set({ diet })} onContinue={() => forward()} />; break;
    case 'avoid': screen = <AvoidScreen title={title} sub={sub} avoid={answers.avoid} dislikes={answers.dislikes} button={button} onChange={(avoid, dislikes) => set({ avoid, dislikes })} onContinue={() => forward()} />; break;
    case 'rhythm': screen = <RhythmScreen title={title} value={answers.rhythm} diet={answers.diet} teen={options.teen} button={button} onPick={rhythm => set({ rhythm })} onContinue={() => forward()} />; break;
    case 'building': screen = <BuildingScreen answers={answers} options={options} today={today} run={runSave} onDone={r => { setResult(r); go('why'); }} />; break;
    case 'why': screen = result ? <WhyScreen answers={answers} options={options} result={result} today={today} onNext={() => go('payoff')} /> : null; break;
    case 'payoff': screen = result ? <PayoffScreen answers={answers} options={options} result={result} today={today} firstName={firstName} button={payoffButton(toFeed)} busy={busy} onNext={() => void finish()} /> : null; break;
  }

  return <>
    <div className="ps-backdrop" aria-hidden="true" />
    <div className="ps-root" data-step={step}>
      {showHead ? <div className="ps-head"><StepProgress dark percent={percent} onBack={back} label={hasHandoff ? 'Signup progress' : 'Plan setup progress'} /></div> : null}
      <div key={step} className={`ps-screen${leaving ? ' leaving' : ''}`}>{screen}</div>
      {step === 'handoff' && fromRect && !state.resumed ? <div className="ps-white" aria-hidden="true" /> : null}
    </div>
    <NewConfirm
      open={!!conflict}
      onOpenChange={open => { if (!open) conflict?.resolve(false); }}
      tone="primary"
      title="Switch to your split?"
      subtitle={conflict ? `You're on ${conflict.planName}. Training by your split ends that plan. Your progress there is saved.` : ''}
      action="Switch plan"
      busy={false}
      error={null}
      onConfirm={() => conflict?.resolve(true)}
    />
  </>;
}
