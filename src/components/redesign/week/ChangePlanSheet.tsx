import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Dumbbell, LayoutGrid, MoreHorizontal, Target, Utensils } from "lucide-react";
import {
  canContinueSetup, chosenSplit, cleanSetupAnswers, setupButton, setupSaveInput, setupSub, setupTitle,
  type SetupAnswers, type SetupOptions, type SetupQuestion, type SetupSaveInput,
} from "@/lib/plan-setup-flow";
import type { PlanSetupResult } from "@/lib/plan-setup.server";
import { isSplitOffered } from "@/lib/training-split";
import { CHANGE_SHEET, changeRows, changeSaves, changeSteps, missingBasics, stopConfirm, stopMenu, type ChangeKey, type StopKind } from "@/lib/week-plan";
import { NewConfirm } from "../NewConfirm";
import { NewSheet } from "../NewSheet";
import { AvoidScreen, DaysScreen, DietScreen, EquipmentScreen, ExperienceScreen, GoalScreen, RhythmScreen, SplitScreen } from "../plan-setup/PlanSetupScreens";
import "../plan-setup/plan-setup.css";
import "./week.css";

const ICON: Record<ChangeKey, React.ReactNode> = {
  days: <CalendarDays size={22} aria-hidden />, split: <LayoutGrid size={22} aria-hidden />, goal: <Target size={22} aria-hidden />, meals: <Utensils size={22} aria-hidden />,
  "add-work": <Dumbbell size={22} aria-hidden />, "add-meals": <Utensils size={22} aria-hidden />,
};

export type ChangePlanSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  answers: SetupAnswers;
  options: SetupOptions;
  workouts: "split" | "plan" | null;
  hasMeals: boolean;
  today: string;
  save: (input: SetupSaveInput) => Promise<PlanSetupResult>;
  /** Training days on a ready-made plan: only the days move. */
  reschedule: (days: number[]) => Promise<unknown>;
  stop: (kind: StopKind) => Promise<unknown>;
  onStartOver: () => void;
  /** After a row's Save: the answers as edited and the part that was saved. */
  onSaved: (answers: SetupAnswers, part: "work" | "meals") => void;
  onStopped: (kind: StopKind) => void;
};

/** "Change plan": the sheet with one row per thing to change, the ••• menu with Stop, and the row's own setup screens. */
export function ChangePlanSheet({ open, onOpenChange, answers, options, workouts, hasMeals, today, save, reschedule, stop, onStartOver, onSaved, onStopped }: ChangePlanSheetProps) {
  const [edit, setEdit] = useState<ChangeKey | null>(null);
  const [menu, setMenu] = useState(false);
  const [confirm, setConfirm] = useState<StopKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const has = { workouts: !!workouts, meals: hasMeals };
  const rows = changeRows({ answers, workouts, meals: hasMeals, mealsOn: options.mealsOn });
  const stops = stopMenu(has);
  const ask = confirm ? stopConfirm(confirm, has) : null;

  const close = (next: boolean) => { if (!next) setMenu(false); onOpenChange(next); };
  const runStop = async () => {
    if (!confirm || busy) return;
    setBusy(true); setError(null);
    try {
      await stop(confirm);
      const kind = confirm;
      setConfirm(null); close(false);
      onStopped(kind);
    } catch { setError("Couldn't do that. Try again."); } finally { setBusy(false); }
  };

  return (
    <>
      <NewSheet open={open && !edit} onOpenChange={close} title={CHANGE_SHEET.title} hideTitle>
        <div className="wk-change-head">
          <p aria-hidden>{CHANGE_SHEET.title}</p>
          {stops.length ? (
            <div className="wk-dots">
              <button type="button" aria-label="More" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}><MoreHorizontal size={22} aria-hidden /></button>
              {menu ? (
                <div className="wk-menu" role="menu">
                  {stops.map((s) => <button key={s.kind} type="button" role="menuitem" onClick={() => { setMenu(false); setError(null); setConfirm(s.kind); }}>{s.label}</button>)}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
        <div className="wk-change-rows" onClick={() => setMenu(false)}>
          {rows.map((r) => (
            <button key={r.key} type="button" className="wk-change-row" onClick={() => setEdit(r.key)}>
              <i>{ICON[r.key]}</i>
              <span><b>{r.title}</b><small>{r.value}</small></span>
              <ChevronRight size={20} aria-hidden />
            </button>
          ))}
        </div>
        <button type="button" className="wk-start-over" onClick={() => { close(false); onStartOver(); }}>{CHANGE_SHEET.startOver}</button>
      </NewSheet>
      {edit ? (
        <PlanEdit kind={edit} initial={answers} options={options} today={today} save={save}
          reschedule={workouts === "plan" && edit === "days" ? reschedule : null}
          // Back from a row's first screen returns to the sheet; closing the sheet returns to the week.
          onClose={() => setEdit(null)}
          onSaved={(a) => { const part = changeSaves(edit); setEdit(null); close(false); onSaved(a, part); }} />
      ) : null}
      <NewConfirm open={!!ask} onOpenChange={(o) => { if (!o) setConfirm(null); }} title={ask?.title ?? ""} subtitle={ask?.body ?? ""} action={ask?.action ?? ""} cancelLabel={ask?.cancel ?? "Cancel"} busy={busy} error={error} onConfirm={() => void runStop()} />
    </>
  );
}

/** One row's own setup screens: the dark plan-setup look with a back arrow, no progress bar, and Save on the last one. */
function PlanEdit({ kind, initial, options, today, save, reschedule, onClose, onSaved }: {
  kind: ChangeKey; initial: SetupAnswers; options: SetupOptions; today: string;
  reschedule: ((days: number[]) => Promise<unknown>) | null;
  save: (input: SetupSaveInput) => Promise<PlanSetupResult>; onClose: () => void; onSaved: (answers: SetupAnswers) => void;
}) {
  const part = changeSaves(kind);
  // Only the part being edited is asked about and saved.
  const o: SetupOptions = { teen: options.teen, mealsOn: true };
  const [answers, setAnswers] = useState<SetupAnswers>({ ...initial, want: part });
  const [missing] = useState<SetupQuestion[]>(() => (reschedule ? [] : missingBasics(initial, part)));
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ planName: string; resolve: (replace: boolean) => void } | null>(null);

  const steps = [...missing, ...changeSteps(kind, answers, o, !!reschedule).filter((s) => !missing.includes(s))];
  const at = Math.min(index, steps.length - 1);
  const step = steps[at]!;
  const last = at === steps.length - 1;
  const set = (patch: Partial<SetupAnswers>) => {
    const next = cleanSetupAnswers({ ...answers, ...patch }, o);
    // Their own split comes back when the days fit it again.
    const split = next.split ?? (initial.split && next.goal === initial.goal && isSplitOffered(initial.split, next.days.length) && !("split" in patch) ? initial.split : null);
    const merged = { ...next, split };
    setAnswers(merged);
    return merged;
  };

  const submit = async (a: SetupAnswers) => {
    if (busy) return;
    if (reschedule) {
      setBusy(true); setError(null);
      try { await reschedule(a.days); onSaved(a); } catch { setError("Couldn't save that. Try again."); } finally { setBusy(false); }
      return;
    }
    const input = setupSaveInput(a, o, today);
    if (!input) { setError("Something is missing. Go back and check your answers."); return; }
    setBusy(true); setError(null);
    try {
      let reply = await save(input);
      if (reply.conflict) {
        const planName = reply.planName;
        const replace = await new Promise<boolean>((resolve) => setConflict({ planName, resolve }));
        setConflict(null);
        if (!replace) return;
        reply = await save({ ...input, replacePlan: true });
        if (reply.conflict) throw new Error("Could not switch plans");
      }
      onSaved(a);
    } catch { setError("Couldn't save that. Try again."); } finally { setBusy(false); }
  };
  const forward = (a: SetupAnswers = answers) => {
    if (!canContinueSetup(step, a, o)) return;
    const list = [...missing, ...changeSteps(kind, a, o, !!reschedule).filter((s) => !missing.includes(s))];
    if (at >= list.length - 1) void submit(a); else setIndex(at + 1);
  };
  const pick = (patch: Partial<SetupAnswers>, done: boolean) => { const a = set(patch); if (done) forward(a); };
  const back = () => (at === 0 ? onClose() : setIndex(at - 1));

  const title = setupTitle(step, answers, o).slice(-1);
  // "Three is plenty to start." is for new members, not for someone changing their days.
  const sub = kind === "days" && step === "days" ? null : setupSub(step, answers);
  const button = busy ? "Saving" : last ? "Save" : step === "avoid" || step === "split" ? setupButton(step, answers, o) ?? "Continue" : "Continue";
  let screen: React.ReactNode = null;
  switch (step) {
    case "goal": screen = <GoalScreen title={title} value={answers.goal} teen={o.teen} onPick={(goal, done) => pick({ goal }, done)} />; break;
    case "experience": screen = <ExperienceScreen title={title} value={answers.experience} onPick={(experience, done) => pick({ experience }, done)} />; break;
    case "equipment": screen = <EquipmentScreen title={title} sub={sub} value={answers.equipment} button={button} onChange={(equipment) => set({ equipment })} onContinue={() => forward()} />; break;
    case "days": screen = <DaysScreen title={title} sub={sub} goal={answers.goal ?? "muscle"} value={answers.days} button={button} onChange={(days) => set({ days })} onContinue={() => forward()} />; break;
    case "split": screen = <SplitScreen title={title} sub={sub} answers={answers} today={today} button={button} onPick={(split) => set({ split })} onContinue={() => { const split = chosenSplit(answers); if (split) pick({ split }, true); }} />; break;
    case "diet": screen = <DietScreen title={title} sub={sub} value={answers.diet} teen={o.teen} button={button} onPick={(diet) => set({ diet })} onContinue={() => forward()} />; break;
    case "avoid": screen = <AvoidScreen title={title} sub={sub} avoid={answers.avoid} dislikes={answers.dislikes} button={button} onChange={(avoid, dislikes) => set({ avoid, dislikes })} onContinue={() => forward()} />; break;
    case "rhythm": screen = <RhythmScreen title={title} value={answers.rhythm} diet={answers.diet} teen={o.teen} button={button} onPick={(rhythm) => set({ rhythm })} onContinue={() => forward()} />; break;
    default: break;
  }

  return (
    <>
      <div className="ps-backdrop" aria-hidden="true" />
      <div className="ps-root" data-step={step} data-edit="">
        <div className="ps-head"><div className="wk-edit-head"><button type="button" aria-label="Back" onClick={back}><ChevronLeft size={26} aria-hidden /></button></div></div>
        <div key={step} className="ps-screen">{screen}</div>
        {error ? <p className="wk-edit-error" role="alert">{error}</p> : null}
      </div>
      <NewConfirm
        open={!!conflict}
        onOpenChange={(open) => { if (!open) conflict?.resolve(false); }}
        tone="primary"
        title="Switch to your split?"
        subtitle={conflict ? `You're on ${conflict.planName}. Training by your split ends that plan. Your progress there is saved.` : ""}
        action="Switch plan"
        busy={false}
        error={null}
        onConfirm={() => conflict?.resolve(true)}
      />
    </>
  );
}
