import { ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { stepProgress, type FirstOpenStep } from '@/lib/first-open';
import './first-open.css';
export function FirstOpenProgress({ step, steps, onBack }: { step: FirstOpenStep; steps: FirstOpenStep[]; onBack?: () => void }) {
  const progress = stepProgress(step, steps);
  return <div className="new-first-progress">
    {onBack ? <Button variant="ghost" className="new-first-back" aria-label={steps[steps.indexOf(step) - 1] === 'birthday' ? 'Back to Pick your birthday' : steps[steps.indexOf(step) - 1] === 'username' ? 'Back to Pick your username' : "Back to What's new"} onClick={onBack}><ChevronLeft /></Button> : <span className="new-first-back-space" aria-hidden="true" />}
    <div className="new-first-track" role="progressbar" aria-label="First-open progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={steps.indexOf(step) + 1}><div style={{ width: `${progress * 100}%` }} /></div>
  </div>;
}