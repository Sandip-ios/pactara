import { useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { APP_PREFS_KEY, useAppPrefs } from '@/hooks/use-app-version';
import { firstOpenHome, firstOpenSteps, nextFirstOpenScreen, refreshFirstOpenSteps, unfinishedStep, type FirstOpenScreen, type FirstOpenStep } from '@/lib/first-open';
import type { QuizOpenState } from '@/hooks/use-quiz-first-open';
import { WhatsNewScreen } from './WhatsNewScreen';
import { PickUsernameScreen } from './PickUsernameScreen';
import { PickBirthdayScreen } from './PickBirthdayScreen';
import { PickPrivacyScreen } from './PickPrivacyScreen';
import { AllSetScreen } from './AllSetScreen';
/** `quiz`: an account made on the public quiz does its first steps in the signup's screens instead (use-quiz-first-open). */
export function FirstOpenFlow({ quiz }: { quiz: QuizOpenState }) {
  const prefs = useAppPrefs();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [cursor, setCursor] = useState<FirstOpenScreen | null>(null);
  const initialStep = useRef<FirstOpenStep | null | undefined>(undefined);
  // Retain visited steps, while birthday saves re-evaluate adult-only privacy.
  const ownSteps = useRef<FirstOpenStep[] | null>(null);
  if (!prefs.isSuccess || !prefs.data) return null;
  const username = prefs.data.username ?? null;
  const birthday = prefs.data.birthday ?? null;
  const privacyChosenAt = prefs.data.privacy_chosen_at ?? null;
  const steps = ownSteps.current ? refreshFirstOpenSteps(ownSteps.current, birthday, privacyChosenAt) : firstOpenSteps(username, birthday, privacyChosenAt);
  ownSteps.current = steps;
  if (initialStep.current === undefined) initialStep.current = unfinishedStep(prefs.data.new_version_seen_at ?? null, username, birthday, privacyChosenAt);
  const step = cursor ?? initialStep.current;
  if (!step) return null;
  if (quiz !== 'none') return <div className="redesign-step3 new-first-open-shell" aria-busy="true" />;
  if (step === 'all-set') return <AllSetScreen username={username} birthday={birthday} isPrivate={prefs.data.is_private} onHome={() => {
    initialStep.current = null;
    setCursor(null);
    void firstOpenHome(navigate);
  }} />;
  const advance = () => {
    setCursor(nextFirstOpenScreen(step, steps));
  };
  const onBack = () => setCursor(steps[Math.max(0, steps.indexOf(step) - 1)] ?? 'whats-new');
  const onComplete = async () => {
    await qc.invalidateQueries({ queryKey: APP_PREFS_KEY });
    await qc.invalidateQueries({ queryKey: ['new-own-profile'] });
    const fresh = qc.getQueryData<typeof prefs.data>(APP_PREFS_KEY);
    const updated = refreshFirstOpenSteps(steps, fresh?.birthday ?? birthday, fresh?.privacy_chosen_at ?? null);
    ownSteps.current = updated;
    setCursor(nextFirstOpenScreen(step, updated));
  };
  if (step === 'whats-new') return <WhatsNewScreen steps={steps} onContinue={advance} />;
  return <div className="redesign-step3 new-first-open-shell">{step === 'privacy'
    ? <PickPrivacyScreen steps={steps} onBack={onBack} onComplete={onComplete} /> : step === 'birthday'
    ? <PickBirthdayScreen steps={steps} onBack={onBack} onComplete={onComplete} />
    : <PickUsernameScreen steps={steps} onBack={onBack} onComplete={onComplete} />}</div>;
}