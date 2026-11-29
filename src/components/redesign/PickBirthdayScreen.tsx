import { useState } from 'react';
import { ArrowRight, Cake } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import type { FirstOpenStep } from '@/lib/first-open';
import { type BirthdayParts, birthdayAge, birthdayBounds, birthdayCanContinue, birthdayISO, birthdayMonths, clampBirthday, daysInMonth, initialBirthday, saveBirthdayAndContinue } from '@/lib/birthday';
import { FirstOpenProgress, type ProgressOverride } from './FirstOpenProgress';
import { BirthdayWheel } from './BirthdayWheel';
import { NewSheet, NewSheetButton } from './NewSheet';
import { newToastApi } from './new-toast';

/** Signup mode: nothing is saved here (no account yet); Continue hands the date back, and any age can be picked so under-13s can be stopped. */
export type BirthdaySignup = { initial: BirthdayParts | null; progress: ProgressOverride; submit: (value: BirthdayParts) => void };
export function PickBirthdayScreen({ steps, onBack, onComplete, signup }: { steps: FirstOpenStep[]; onBack: () => void; onComplete: () => Promise<void>; signup?: BirthdaySignup }) {
  const [today] = useState(() => new Date());
  const minAge = signup ? 0 : 13;
  const [value, setValue] = useState(() => signup?.initial ?? initialBirthday(today));
  const [moved, setMoved] = useState(Boolean(signup?.initial));
  const [busy, setBusy] = useState(false);
  const [why, setWhy] = useState(false);
  const { minYear, max } = birthdayBounds(today, minAge);
  const range = (min: number, last: number) => Array.from({ length: last - min + 1 }, (_, i) => min + i);
  const change = (key: 'year' | 'month' | 'day', next: number) => { setMoved(true); setValue(current => clampBirthday({ ...current, [key]: next }, today, minAge)); };
  const save = async () => {
    if (!birthdayCanContinue(moved, busy)) return;
    if (signup) { signup.submit(value); return; }
    setBusy(true);
    try {
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Please sign in again.');
      await saveBirthdayAndContinue(moved, () => supabase.from('profiles').update({ birthday: birthdayISO(value) }).eq('id', auth.user.id), onComplete);
    } catch (error) { newToastApi.error(error instanceof Error ? error.message : 'Could not save your birthday. Please try again.'); }
    finally { setBusy(false); }
  };
  return <div className="redesign-step3 new-pick-username new-pick-birthday">
    <FirstOpenProgress steps={steps} step="birthday" onBack={onBack} override={signup?.progress} />
    <div className="new-username-content new-birthday-content">
      <h1>When's your birthday?</h1>
      <p>You need to be 13 or older to use Pactara. This won't show on your profile.</p>
      <div className="new-birthday-summary" aria-live="polite"><Cake aria-hidden="true" /><span className={moved ? '' : 'placeholder'}>{moved ? `${birthdayMonths[value.month - 1]} ${value.day}, ${value.year}` : 'Pick your birthday'}</span>{moved && <small>{birthdayAge(value, today)} years old</small>}</div>
      <div className="new-birthday-wheels">
        <div className="new-birthday-selection" aria-hidden="true" />
        <BirthdayWheel label="Month" values={range(1, value.year === max.year ? max.month : 12)} value={value.month} text={month => birthdayMonths[month - 1] ?? ''} onChange={month => change('month', month)} disabled={busy} />
        <BirthdayWheel label="Day" values={range(1, value.year === max.year && value.month === max.month ? max.day : daysInMonth(value.year, value.month))} value={value.day} text={String} onChange={day => change('day', day)} disabled={busy} />
        <BirthdayWheel label="Year" values={range(minYear, max.year)} value={value.year} text={String} onChange={year => change('year', year)} disabled={busy} />
      </div>
      <Button variant="ghost" className="new-birthday-why" onClick={() => setWhy(true)}>Why we ask</Button>
    </div>
    <div className="new-username-footer"><Button className="new-username-continue" onClick={save} disabled={!birthdayCanContinue(moved, busy)}>Continue<ArrowRight /></Button></div>
    <NewSheet open={why} onOpenChange={setWhy} title="Why we ask for your birthday" contentClassName="new-birthday-sheet" description="Your birthday never shows on your profile.">
      <p className="new-birthday-explainer">Pactara is for people 13 and older, and a few things work differently for members under 18. Your birthday never shows on your profile.</p>
      <NewSheetButton onClick={() => setWhy(false)}>Got it</NewSheetButton>
    </NewSheet>
  </div>;
}