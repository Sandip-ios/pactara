import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { APP_PREFS_KEY, useAppPrefs } from '@/hooks/use-app-version';
import { firstOpenSteps, unfinishedStep } from '@/lib/first-open';
import { WhatsNewScreen } from './WhatsNewScreen';
import { PickUsernameScreen } from './PickUsernameScreen';
export function FirstOpenFlow() {
  const prefs = useAppPrefs();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [back, setBack] = useState(false);
  if (!prefs.isSuccess || !prefs.data) return null;
  const username = prefs.data.username ?? null;
  const steps = firstOpenSteps(username);
  const step = unfinishedStep(prefs.data.new_version_seen_at ?? null, username);
  if (!step) return null;
  if (back || step === 'whats-new') return <WhatsNewScreen steps={steps} onContinue={() => { setBack(false); if (username !== null) navigate({ to: '/home' }); }} />;
  return <div className="redesign-step3 new-first-open-shell"><PickUsernameScreen steps={steps} onBack={() => setBack(true)} onComplete={async () => {
    await qc.invalidateQueries({ queryKey: APP_PREFS_KEY });
    await qc.invalidateQueries({ queryKey: ['new-own-profile'] });
    navigate({ to: '/home' });
  }} /></div>;
}