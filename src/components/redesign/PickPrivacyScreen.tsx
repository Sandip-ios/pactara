import { useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { ArrowRight, Flame, Globe, LoaderCircle, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { chooseProfilePrivacy } from '@/lib/follows.functions';
import type { FirstOpenStep } from '@/lib/first-open';
import { FirstOpenProgress, type ProgressOverride } from './FirstOpenProgress';

/** Signup mode: signup copy, no "Like before" badge, and Continue hands the choice back (saved after the account exists). */
export type PrivacySignup = { initial: boolean; progress: ProgressOverride; submit: (isPrivate: boolean) => void };
export function PickPrivacyScreen({ steps, onBack, onComplete, signup }: { steps: FirstOpenStep[]; onBack: () => void; onComplete: () => Promise<void>; signup?: PrivacySignup }) {
  const [isPrivate, setPrivate] = useState(signup?.initial ?? true);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const choose = useServerFn(chooseProfilePrivacy);
  const save = async () => {
    if (busy) return;
    if (signup) { signup.submit(isPrivate); return; }
    setBusy(true); setFailed(false);
    try { await choose({ data: { private: isPrivate } }); await onComplete(); }
    catch { setFailed(true); }
    finally { setBusy(false); }
  };
  return <div className="redesign-step3 new-pick-username new-pick-privacy">
    <FirstOpenProgress steps={steps} step="privacy" onBack={onBack} override={signup?.progress} />
    <div className="new-username-content new-privacy-content">
      <h1>Who can see your profile?</h1>
      <p>{signup ? 'Pick what feels right. You can change it any time in Account privacy.' : 'Profiles are new. Pick what feels right. You can change it any time in Account privacy.'}</p>
      <div className="new-privacy-options" role="radiogroup" aria-label="Who can see your profile?" onKeyDown={event => {
        if (['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
          event.preventDefault(); setPrivate(value => !value);
          const options = event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]');
          options[isPrivate ? 1 : 0]?.focus();
        }
      }}>
        {[true, false].map(value => {
          const selected = isPrivate === value;
          const Icon = value ? Lock : Globe;
          return <Button key={String(value)} variant="ghost" role="radio" aria-checked={selected} tabIndex={selected ? 0 : -1} className="new-privacy-option" data-selected={selected} onClick={() => setPrivate(value)}>
            <span className="new-privacy-icon"><Icon size={22} aria-hidden="true" /></span>
            <span className="new-privacy-copy"><span className="new-privacy-label">{value ? 'Private' : 'Public'}{value && !signup && <span className="new-privacy-badge">Like before</span>}</span>
              <span className="new-privacy-description">{value ? 'Only people you approve can follow you and see your posts.' : 'Anyone can find you, follow you and see your posts. Your posts can show in Discover.'}</span>
            </span><span className="new-privacy-radio" aria-hidden="true">{selected && <span />}</span>
          </Button>;
        })}
      </div>
      <div className="new-privacy-note"><Flame size={16} aria-hidden="true" /><span>{signup ? 'Either way, anyone in a crew with you always sees your check-ins.' : 'Either way, your crews always see your check-ins, like they do today.'}</span></div>
      {failed && <p className="new-privacy-error" role="alert">Couldn't save. Please try again.</p>}
    </div>
    <div className="new-username-footer"><Button className="new-username-continue" onClick={save} aria-busy={busy}>Continue{busy ? <LoaderCircle className="animate-spin" size={18} /> : <ArrowRight size={18} />}</Button></div>
  </div>;
}