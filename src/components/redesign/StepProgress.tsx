import { useEffect, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import './step-progress.css';

/** What the previous step's header showed, so the bar continues from there instead of restarting. */
let last: { percent: number; back: boolean } | null = null;

/**
 * The one signup progress bar. Without a back arrow the bar starts at the
 * content's left edge (no reserved space); when the next step has an arrow the
 * bar's left edge slides over, and the fill grows on from the previous step.
 */
export function StepProgress({ percent, onBack, label, backLabel = 'Back', dark = false, now, max }: {
  percent: number; onBack?: (() => void) | undefined; label: string; backLabel?: string | undefined; dark?: boolean; now?: number; max?: number;
}) {
  const hasBack = !!onBack;
  const [shown, setShown] = useState(() => ({ percent: last ? last.percent : percent, back: last ? last.back : hasBack }));
  useEffect(() => {
    const mine = { percent, back: hasBack };
    last = mine;
    const id = requestAnimationFrame(() => setShown({ percent, back: hasBack }));
    return () => {
      cancelAnimationFrame(id);
      // Only the very next step continues from here; a flow opened later starts fresh.
      setTimeout(() => { if (last === mine) last = null; }, 1500);
    };
  }, [percent, hasBack]);
  return <div className={`step-progress${dark ? ' dark' : ''}`}>
    <span className="step-progress-back" data-open={shown.back && hasBack ? '' : undefined}>
      {onBack ? <button type="button" aria-label={backLabel} onClick={onBack}><ChevronLeft aria-hidden="true" /></button> : null}
    </span>
    <div className="step-progress-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max ?? 100} aria-valuenow={now ?? Math.round(percent)}>
      <div style={{ width: `${Math.max(0, Math.min(100, shown.percent))}%` }} />
    </div>
  </div>;
}
