import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, CircleX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { availableUsernames, normalizeUsername, validUsername, savePickedUsername, type FirstOpenStep } from '@/lib/first-open';
import { FirstOpenProgress, type ProgressOverride } from './FirstOpenProgress';

const check = async (candidate: string) => {
  const { data, error } = await supabase.rpc('is_profile_username_available', { candidate });
  if (error) throw new Error('Could not check your username. Please try again.');
  return data === true;
};
/** Signup mode: prefill from the typed name, check through `check`, and hand the pick to `submit` ('taken' shows the taken state). */
export type UsernameSignup = { name: string; initial: string | null; initialTaken?: boolean; progress: ProgressOverride; check: (candidate: string) => Promise<boolean>; submit: (username: string) => Promise<'ok' | 'taken'> };
export function PickUsernameScreen({ steps, onBack, onComplete, signup }: { steps: FirstOpenStep[]; onBack?: () => void; onComplete: () => Promise<void>; signup?: UsernameSignup }) {
  const checkName = signup?.check ?? check;
  const [value, setValue] = useState('');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [state, setState] = useState<'checking' | 'available' | 'taken' | 'invalid'>('checking');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [viewport, setViewport] = useState<{ height: number; top: number; keyboard: boolean } | null>(null);
  const generation = useRef(0);
  const initialized = useRef(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const revealInput = () => {
    const content = contentRef.current;
    const fields = fieldsRef.current;
    const input = inputRef.current;
    if (!content || !fields || !input) return;
    const bounds = content.getBoundingClientRect();
    const fieldBounds = fields.getBoundingClientRect();
    const inputBounds = input.getBoundingClientRect();
    // Reveal the whole input/status/suggestions group when it fits. Otherwise
    // reveal the input first; the remaining fields stay reachable by scrolling.
    if (fieldBounds.height + 24 <= content.clientHeight) {
      content.scrollTop += Math.max(0, fieldBounds.bottom - bounds.bottom + 24);
    } else {
      content.scrollTop += inputBounds.top - bounds.top - 12;
    }
  };
  useEffect(() => {
    if (!viewport?.keyboard || document.activeElement !== inputRef.current) return;
    const frame = requestAnimationFrame(revealInput);
    return () => cancelAnimationFrame(frame);
  }, [viewport?.height, viewport?.keyboard, viewport?.top]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let name = signup?.name ?? '';
      if (!signup) {
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) throw new Error('Please sign in again.');
        const { data, error: loadError } = await supabase.from('profiles').select('name').eq('id', auth.user.id).single();
        if (loadError) throw loadError;
        name = data.name;
      }
      const names = await availableUsernames(name, checkName);
      if (cancelled) return;
      initialized.current = true;
      if (signup?.initial) {
        const others = [names.prefill, ...names.suggestions].filter(n => n !== signup.initial);
        setValue(signup.initial); setSuggestions(others.slice(0, 3)); setState(signup.initialTaken ? 'taken' : 'checking');
      } else { setValue(names.prefill); setSuggestions(names.suggestions); setState('available'); }
    })().catch(() => { if (!cancelled) { initialized.current = true; setError('Could not load suggestions. Enter a username to try again.'); } });
    return () => { cancelled = true; };
  }, []);
  useEffect(() => {
    const vv = window.visualViewport;
    const update = () => setViewport({ height: vv?.height ?? window.innerHeight, top: vv?.offsetTop ?? 0, keyboard: window.innerHeight - (vv?.height ?? window.innerHeight) > 100 });
    update(); vv?.addEventListener('resize', update); vv?.addEventListener('scroll', update);
    return () => { vv?.removeEventListener('resize', update); vv?.removeEventListener('scroll', update); };
  }, []);
  const change = (candidate: string) => {
    generation.current += 1;
    setValue(normalizeUsername(candidate)); setError(''); setState(validUsername(normalizeUsername(candidate)) ? 'checking' : 'invalid');
  };
  useEffect(() => {
    if (!initialized.current || state !== 'checking' || !validUsername(value)) return;
    const version = generation.current;
    const timer = setTimeout(() => {
      checkName(value).then(available => { if (version === generation.current) setState(available ? 'available' : 'taken'); }).catch(e => { if (version === generation.current) setError(e.message); });
    }, 400);
    return () => clearTimeout(timer);
  }, [value, state]);
  const save = async () => {
    if (state !== 'available' || busy) return;
    setBusy(true); setError('');
    try {
      if (signup) {
        if (await signup.submit(value) === 'taken') setState('taken');
        return;
      }
      const { data: auth } = await supabase.auth.getUser();
      if (!auth.user) throw new Error('Please sign in again.');
      const result = await savePickedUsername(() => supabase.from('profiles').update({ username: value }).eq('id', auth.user.id));
      if (result === 'taken') { setState('taken'); return; }
      await onComplete();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save your username. Please try again.'); }
    finally { setBusy(false); }
  };
  const invalid = state === 'taken' || state === 'invalid';
  return <div className="redesign-step3 new-pick-username" style={viewport ? { height: viewport.height, top: viewport.top, bottom: 'auto' } : undefined}>
    <FirstOpenProgress steps={steps} step="username" onBack={onBack} override={signup?.progress} />
    <div className="new-username-content" ref={contentRef}>
      <h1>Pick your username</h1>
      <p>{signup ? 'People can find and tag you. We made this from your name. Change it now or any time.' : 'New in Pactara: people can find and tag you. We made this from your name. Change it now or any time.'}</p>
      <div className="new-username-fields" ref={fieldsRef}>
      <div className={`new-username-input${invalid ? ' invalid' : ''}`}><span>@</span><input ref={inputRef} onFocus={() => { requestAnimationFrame(revealInput); }} aria-label="Username" aria-invalid={invalid} aria-describedby="username-status" value={value} onChange={e => change(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} disabled={!initialized.current || busy} />{state === 'available' && <Check aria-label="Available" />}</div>
      <div id="username-status" aria-live="polite" className={`new-username-status${invalid || error ? ' error' : ''}`}>
        {(invalid || error) && <CircleX />}
        {error || (state === 'available' ? "It's available." : state === 'taken' ? 'That username is taken. Try one of these:' : state === 'invalid' ? 'Use 3 to 30 letters, numbers, dots or underscores.' : '')}
      </div>
      {state !== 'taken' && suggestions.length > 0 && <div className="new-username-or">Or try</div>}
      <div className={`new-username-chips${state === 'taken' ? ' taken' : ''}`}>{suggestions.map(name => <Button key={name} variant="outline" className="new-username-chip" disabled={busy} onClick={() => change(name)}>{name}</Button>)}</div>
      </div>
    </div>
    <div className={`new-username-footer${viewport?.keyboard ? ' keyboard' : ''}`}><Button className="new-username-continue" onClick={save} disabled={state !== 'available' || busy}>Continue<ArrowRight /></Button></div>
  </div>;
}