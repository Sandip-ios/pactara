import { useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { APP_PREFS_KEY, useAppPrefs } from '@/hooks/use-app-version';
import { firstOpenSteps, unfinishedStep, type FirstOpenStep } from '@/lib/first-open';
import { WhatsNewScreen } from './WhatsNewScreen';
import { PickUsernameScreen } from './PickUsernameScreen';
import { PickBirthdayScreen } from './PickBirthdayScreen';
export function FirstOpenFlow() {
  const prefs = useAppPrefs();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [cursor, setCursor] = useState<FirstOpenStep | null>(null);
  // Keep the member's own step list stable through saves in this open flow.
  const ownSteps = useRef<FirstOpenStep[] | null>(null);
  if (!prefs.isSuccess || !prefs.data) return null;
  const username = prefs.data.username ?? null;
  const birthday = prefs.data.birthday ?? null;
  const steps = ownSteps.current ?? firstOpenSteps(username, birthday);
  ownSteps.current = steps;
  const step = cursor ?? unfinishedStep(prefs.data.new_version_seen_at ?? null, username, birthday);
  if (!step) return null;
  const advance = () => {
    const next = steps[steps.indexOf(step) + 1];
    setCursor(next ?? null);
    if (!next) navigate({ to: '/home' });
  };
  const onBack = () => setCursor(steps[Math.max(0, steps.indexOf(step) - 1)] ?? 'whats-new');
  const onComplete = async () => {
    await qc.invalidateQueries({ queryKey: APP_PREFS_KEY });
    await qc.invalidateQueries({ queryKey: ['new-own-profile'] });
    advance();
  };
  if (step === 'whats-new') return <WhatsNewScreen steps={steps} onContinue={advance} />;
  return <div className="redesign-step3 new-first-open-shell">{step === 'birthday'
    ? <PickBirthdayScreen steps={steps} onBack={onBack} onComplete={onComplete} />
    : <PickUsernameScreen steps={steps} onBack={onBack} onComplete={onComplete} />}</div>;
}