import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { stepProgress, type FirstOpenStep } from '@/lib/first-open';
import { StepProgress } from './StepProgress';
import './first-open.css';
/** `percent` places the step on the one signup bar; without it the bar is index / total. */
export type ProgressOverride = { index: number; total: number; label: string; backLabel?: string; percent?: number; dark?: boolean };
/** `override` lets another flow (the new signup) reuse this header with its own position. */
export function FirstOpenProgress({ step, steps, onBack, override }: { step: FirstOpenStep; steps: FirstOpenStep[]; onBack?: () => void; override?: ProgressOverride | undefined }) {
  const index = override ? override.index : steps.indexOf(step) + 1;
  const total = override ? override.total : steps.length;
  const progress = override ? override.index / override.total : stepProgress(step, steps);
  const backLabel = override ? override.backLabel ?? 'Back' : steps[steps.indexOf(step) - 1] === 'birthday' ? 'Back to Pick your birthday' : steps[steps.indexOf(step) - 1] === 'username' ? 'Back to Pick your username' : "Back to What's new";
  // The signup's bar: no reserved arrow space, and it carries on from the previous step.
  if (override) return <div className="new-first-progress"><StepProgress percent={override.percent ?? progress * 100} onBack={onBack} label={override.label} backLabel={backLabel} now={index} max={total} dark={override.dark === true} /></div>;
  return <div className="new-first-progress">
    {onBack ? <Button variant="ghost" className="new-first-back" aria-label={backLabel} onClick={onBack}><ChevronLeft /></Button> : <span className="new-first-back-space" aria-hidden="true" />}
    <div className="new-first-track" role="progressbar" aria-label="First-open progress" aria-valuemin={0} aria-valuemax={total} aria-valuenow={index}><div style={{ width: `${progress * 100}%` }} /></div>
  </div>;
}