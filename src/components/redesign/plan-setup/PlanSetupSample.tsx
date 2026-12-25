import { useEffect, useMemo, useState } from 'react';
import { samplePayoff } from '@/lib/payoff-demo';
import { parseDemoOptions } from '@/lib/plan-setup-demo';
import { setupWant } from '@/lib/plan-setup-flow';
import { payoffNotes } from '@/lib/setup-week';
import { PayoffScreen, type PayoffHostProps } from './PlanSetupResult';

/** The sample flow's last screen: no account, so the days come from the made-up save reply. ?slow=1 and ?weekfail=1 show the loading and the fallback. */
export function PlanSetupSample({ result, answers, options, today, firstName, shown, button, busy, onNext }: PayoffHostProps) {
  const [demo] = useState(() => parseDemoOptions(window.location.search));
  const [waiting, setWaiting] = useState(demo.slow);
  useEffect(() => {
    if (!shown || !demo.slow) return;
    const t = setTimeout(() => setWaiting(false), 4000);
    return () => clearTimeout(t);
  }, [shown, demo.slow]);
  const week = useMemo(() => samplePayoff(result, answers, today, { failed: demo.weekFail }), [result, answers, today, demo.weekFail]);
  if (!shown) return null;
  const hasWeek = !!result.workout || !!result.mealPlan;
  return <PayoffScreen firstName={firstName} line={week.line} notes={payoffNotes(result, setupWant(answers, options) ?? 'both')}
    days={!hasWeek ? [] : waiting ? null : week.days} open={week.open} button={button} busy={busy} onNext={onNext} />;
}
