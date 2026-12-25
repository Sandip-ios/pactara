import { useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowRight, Cake, Camera, Check, ChevronLeft, ChevronRight, CircleX, Compass, Eye, EyeOff, Flame, Image as ImageIcon, LoaderCircle, Lock, Users, WifiOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { showPasswordError, validSignupEmail, validSignupPassword, canCreateAccount } from '@/lib/new-signup';
import { FirstOpenProgress, type ProgressOverride } from '../FirstOpenProgress';
import { NewAvatarFallback } from '../NewAvatarFallback';
import { NewSheet, NewSheetIcon, NewSheetRow } from '../NewSheet';

/** Standard step layout: progress header, scrolling content, pinned Continue. */
export function SignupStep({ progress, onBack, children, footer, className = '', dark = false }: { progress?: ProgressOverride | undefined; onBack?: (() => void) | undefined; children: ReactNode; footer: ReactNode; className?: string; /** The dark studio look (crew step). */ dark?: boolean }) {
  return <div className={`redesign-step3 new-pick-username new-signup-step ${dark ? 'new-signup-dark ' : ''}${className}`}>
    {progress ? <FirstOpenProgress steps={[]} step="username" onBack={onBack} override={dark ? { ...progress, dark: true } : progress} />
      : <div className="new-first-progress">{onBack ? <Button variant="ghost" className="new-first-back" aria-label="Back" onClick={onBack}><ChevronLeft /></Button> : null}</div>}
    <div className="new-username-content">{children}</div>
    <div className="new-username-footer">{footer}</div>
  </div>;
}
export function ContinueButton({ children = 'Continue', disabled, busy, onClick }: { children?: ReactNode; disabled?: boolean; busy?: boolean; onClick: () => void }) {
  return <Button className="new-username-continue" onClick={onClick} disabled={disabled} aria-busy={busy}>{children}{busy ? <LoaderCircle className="animate-spin" size={18} /> : <ArrowRight size={18} />}</Button>;
}

export function WelcomeScreen({ onCreate, onLogin }: { onCreate: () => void; onLogin: () => void }) {
  return <div className="redesign-step3 new-signup-welcome">
    <div className="new-signup-welcome-brand"><div className="new-signup-logo"><span>P</span>actara</div><p>Work out with your people.<br />Show up for each other.</p></div>
    <div className="new-signup-welcome-actions">
      <Button className="new-signup-primary" onClick={onCreate}>Create account</Button>
      <Button variant="outline" className="new-signup-outline" onClick={onLogin}>Log in</Button>
      <div className="new-signup-legal">By continuing you agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.</div>
    </div>
  </div>;
}

export function NameScreen({ progress, initial, onBack, onSubmit }: { progress: ProgressOverride; initial: string; onBack: () => void; onSubmit: (name: string) => void }) {
  const [name, setName] = useState(initial);
  const ok = name.trim().length > 0;
  return <SignupStep progress={progress} onBack={onBack} footer={<ContinueButton disabled={!ok} onClick={() => ok && onSubmit(name.trim())} />}>
    <h1>What's your name?</h1>
    <p>It shows on your profile. You can change it any time.</p>
    <label className="new-signup-label" htmlFor="signup-name">NAME</label>
    <input id="signup-name" className="new-signup-field" value={name} maxLength={80} autoComplete="name" autoCapitalize="words" onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && ok) onSubmit(name.trim()); }} />
  </SignupStep>;
}

export function TooYoungScreen({ onBack }: { onBack: () => void }) {
  return <SignupStep onBack={onBack} className="new-signup-center" footer={<Button className="new-username-continue" onClick={onBack}>Go back</Button>}>
    <div className="new-signup-young-icon"><Cake size={38} aria-hidden="true" /></div>
    <h2>You can't sign up yet</h2>
    <p>You need to be at least 13 to use Pactara. If you entered the wrong date, go back and fix it.</p>
  </SignupStep>;
}

const TEEN_ROWS = [
  { Icon: Users, title: 'You choose who follows you', text: 'People send a request. Only people you approve see your posts.' },
  { Icon: Compass, title: 'Your posts stay out of Discover', text: "Strangers won't come across them." },
  { Icon: Flame, title: 'Crews work the same', text: 'Anyone in a crew with you still sees your check-ins.' },
];
export function TeenPrivateScreen({ progress, onBack, onContinue }: { progress: ProgressOverride; onBack: () => void; onContinue: () => void }) {
  return <SignupStep progress={progress} onBack={onBack} footer={<ContinueButton onClick={onContinue} />}>
    <div className="new-signup-teen-lock"><Lock size={30} aria-hidden="true" /></div>
    <h1 className="new-signup-wrap">Your account starts private</h1>
    <p>Because you're under 18, we keep your account private.</p>
    <ul className="new-signup-teen-list">{TEEN_ROWS.map(({ Icon, title, text }) => <li key={title}><span><Icon size={20} aria-hidden="true" /></span><div><strong>{title}</strong><small>{text}</small></div></li>)}</ul>
    <div className="new-signup-teen-note">You can make your account public when you turn 18.</div>
  </SignupStep>;
}

export type AccountState = { usedEmail: string | null; offline: boolean; error: string | null };
export function AccountScreen({ progress, onBack, busy, state, onSubmit, onLogInInstead }: { progress: ProgressOverride; onBack: () => void; busy: boolean; state: AccountState; onSubmit: (email: string, password: string) => void; onLogInInstead: (email: string) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState(false);
  const emailUsed = state.usedEmail !== null && email.trim().toLowerCase() === state.usedEmail;
  const shortError = showPasswordError(password, touched);
  const ready = canCreateAccount(email, password, state.usedEmail, busy);
  const submit = () => { setTouched(true); if (ready) onSubmit(email.trim(), password); };
  return <SignupStep progress={progress} onBack={busy ? undefined : onBack} footer={<ContinueButton disabled={!ready} busy={busy} onClick={submit}>{state.offline ? 'Try again' : 'Continue'}</ContinueButton>}>
    <h1>Email and password</h1>
    <p>You'll use these to log in.</p>
    <label className="new-signup-label" htmlFor="signup-email">EMAIL ADDRESS</label>
    <input id="signup-email" className={`new-signup-field${emailUsed ? ' error' : ''}`} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} aria-invalid={emailUsed} disabled={busy} onChange={e => setEmail(e.target.value)} />
    {emailUsed && <div className="new-signup-used" role="alert">There's already an account with this email.<Button variant="ghost" className="new-signup-used-link" onClick={() => onLogInInstead(email.trim())}>Log in instead</Button></div>}
    <label className="new-signup-label" htmlFor="signup-password">PASSWORD</label>
    <div className={`new-signup-field new-signup-password${shortError ? ' error' : ''}`}>
      <input id="signup-password" type={show ? 'text' : 'password'} autoComplete="new-password" value={password} aria-invalid={shortError} aria-describedby="signup-password-status" disabled={busy} onChange={e => setPassword(e.target.value)} onBlur={() => setTouched(true)} onKeyDown={e => { if (e.key === 'Enter') submit(); }} />
      <Button variant="ghost" className="new-signup-eye" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(v => !v)}>{show ? <EyeOff size={20} /> : <Eye size={20} />}</Button>
    </div>
    <div id="signup-password-status" aria-live="polite">
      {validSignupPassword(password) && <div className="new-signup-ok"><Check size={16} aria-hidden="true" />At least 8 characters</div>}
      {shortError && <div className="new-signup-short"><CircleX size={16} aria-hidden="true" />Use at least 8 characters.</div>}
    </div>
    {state.offline && <div className="new-signup-offline" role="alert"><WifiOff size={20} aria-hidden="true" /><div><strong>No internet connection</strong><span>Nothing was lost. Try again when you're back online.</span></div></div>}
    {state.error && !state.offline && <div className="new-signup-short" role="alert"><CircleX size={16} aria-hidden="true" />{state.error}</div>}
  </SignupStep>;
}

export function PhotoScreen({ progress, preview, uploading, busy, onPickLibrary, onPickCamera, onSkip, onDone }: { progress: ProgressOverride; preview: string | null; uploading: boolean; busy: boolean; onPickLibrary: () => void; onPickCamera: () => void; onSkip: () => void; onDone: () => void }) {
  const [sheet, setSheet] = useState(false);
  const pick = (run: () => void) => { setSheet(false); run(); };
  const footer = preview
    ? <><ContinueButton busy={busy} disabled={busy || uploading} onClick={onDone}>Done</ContinueButton><Button variant="ghost" className="new-signup-text-button" disabled={busy || uploading} onClick={() => setSheet(true)}>Change photo</Button></>
    : <><Button className="new-username-continue" disabled={uploading || busy} aria-busy={uploading} onClick={() => setSheet(true)}>{uploading ? <LoaderCircle className="animate-spin" size={18} /> : null}Add photo</Button><Button variant="ghost" className="new-signup-text-button" disabled={uploading || busy} onClick={onSkip}>Skip for now</Button></>;
  return <SignupStep progress={progress} footer={footer}>
    <h1>{preview ? 'Looking good' : 'Add a profile photo'}</h1>
    <p>It shows on your profile and next to your check-ins.</p>
    {preview ? <img className="new-signup-photo" src={preview} alt="Your profile photo" />
      : <div className="new-signup-avatar" aria-hidden="true"><NewAvatarFallback /></div>}
    <NewSheet open={sheet} onOpenChange={setSheet} title="Add a photo" contentClassName="new-signup-photo-sheet">
      <NewSheetRow title="Choose from library" leading={<NewSheetIcon><ImageIcon /></NewSheetIcon>} trailing={<ChevronRight className="new-signup-chevron" />} onClick={() => pick(onPickLibrary)} />
      <NewSheetRow title="Take a photo" leading={<NewSheetIcon><Camera /></NewSheetIcon>} trailing={<ChevronRight className="new-signup-chevron" />} onClick={() => pick(onPickCamera)} />
      <Button variant="ghost" className="new-signup-sheet-cancel" onClick={() => setSheet(false)}>Cancel</Button>
    </NewSheet>
  </SignupStep>;
}
