import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { supabase } from '@/integrations/supabase/client';
import { useAvatarPicker } from '@/components/profile/use-avatar-picker';
import { clearPendingInvite, getPendingInvite } from '@/lib/pending-invite';
import { clearSignupResume, getSignupResume, saveSignupResume } from '@/lib/signup-resume';
import { birthdayISO, type BirthdayParts } from '@/lib/birthday';
import { savePickedUsername } from '@/lib/first-open';
import { chooseProfilePrivacy } from '@/lib/follows.functions';
import { joinGroupById, setMyName } from '@/lib/groups.functions';
import { saveMyTimezone } from '@/lib/daily-posts.functions';
import { checkSignupUsername, finishNewSignupSetup } from '@/lib/new-signup.functions';
import { ageBand, NEW_SIGNUP_RESUME_STEP, nextSignupStep, previousSignupStep, signupErrorKind, signupProgress, type AgeBand, type NewSignupStep } from '@/lib/new-signup';
import { PickUsernameScreen } from '../PickUsernameScreen';
import { PickBirthdayScreen } from '../PickBirthdayScreen';
import { PickPrivacyScreen } from '../PickPrivacyScreen';
import { AccountScreen, NameScreen, PhotoScreen, TeenPrivateScreen, TooYoungScreen, WelcomeScreen, type AccountState } from './NewSignupScreens';
import '../first-open.css';
import './new-signup.css';

type Draft = { step: NewSignupStep; name: string; username: string | null; birthday: BirthdayParts | null; isPrivate: boolean };
const DRAFT_KEY = 'new-signup-draft';
const EMPTY: Draft = { step: 'welcome', name: '', username: null, birthday: null, isPrivate: true };
const PRE_ACCOUNT: NewSignupStep[] = ['welcome', 'name', 'username', 'birthday', 'too-young', 'privacy', 'teen', 'account'];
function readDraft(): Draft {
  try { const raw = sessionStorage.getItem(DRAFT_KEY); if (raw) return { ...EMPTY, ...(JSON.parse(raw) as Partial<Draft>) }; } catch { /* storage unavailable */ }
  return EMPTY;
}
const waitForToken = async () => {
  for (let i = 0; i < 20; i++) {
    if ((await supabase.auth.getSession()).data.session?.access_token) return;
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error("Couldn't start your session. Please try again.");
};

export function NewSignupFlow() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [ready, setReady] = useState(false);
  const [accountExists, setAccountExists] = useState(false);
  const [usernameTaken, setUsernameTaken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<AccountState>({ usedEmail: null, offline: false, error: null });
  const checkName = useServerFn(checkSignupUsername);
  const finishSetup = useServerFn(finishNewSignupSetup);
  const saveName = useServerFn(setMyName);
  const choosePrivacy = useServerFn(chooseProfilePrivacy);
  const join = useServerFn(joinGroupById);
  const saveTz = useServerFn(saveMyTimezone);
  const avatar = useAvatarPicker(true);
  const cameraInput = useRef<HTMLInputElement>(null);
  const [invitedGroupId] = useState<string | null>(() => (typeof window === 'undefined' ? null : getPendingInvite()));

  useEffect(() => {
    // Closing the app after the account exists resumes on the photo step.
    if (getSignupResume()?.step === NEW_SIGNUP_RESUME_STEP) {
      void supabase.auth.getSession().then(({ data }) => {
        if (data.session) { setAccountExists(true); setDraft(d => ({ ...d, step: 'photo' })); }
        else clearSignupResume();
        setReady(true);
      });
      return;
    }
    const saved = readDraft();
    setDraft(PRE_ACCOUNT.includes(saved.step) ? saved : { ...saved, step: 'welcome' });
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready || accountExists) return;
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage unavailable */ }
  }, [draft, ready, accountExists]);

  if (!ready) return <div className="redesign-step3 new-first-open-shell" />;
  const band: AgeBand | null = draft.birthday ? ageBand(draft.birthday, new Date()) : null;
  const go = (step: NewSignupStep) => setDraft(d => ({ ...d, step }));
  const back = () => go(previousSignupStep(draft.step, band));
  const progress = (step: NewSignupStep) => ({ ...signupProgress(step, band), label: 'Signup progress' });
  const check = async (candidate: string) => (await checkName({ data: { candidate } })).available;

  const createAccount = async (email: string, password: string) => {
    if (busy) return;
    setBusy(true);
    setAccount(a => ({ ...a, offline: false, error: null }));
    try {
      if (typeof navigator !== 'undefined' && !navigator.onLine) throw Object.assign(new Error('offline'), { name: 'AuthRetryableFetchError' });
      const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name: draft.name } } });
      if (error) throw error;
      if (!data.session) {
        const signIn = await supabase.auth.signInWithPassword({ email, password });
        if (signIn.error) throw signIn.error;
      }
    } catch (e) {
      const kind = signupErrorKind(e, typeof navigator === 'undefined' ? true : navigator.onLine);
      setAccount(kind === 'email-used' ? { usedEmail: email.toLowerCase(), offline: false, error: null }
        : kind === 'offline' ? { usedEmail: null, offline: true, error: null }
        : { usedEmail: null, offline: false, error: 'Something went wrong. Please try again.' });
      setBusy(false);
      return;
    }
    // The account exists from here on: save what was picked before it existed.
    setAccountExists(true);
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* storage unavailable */ }
    saveSignupResume({ step: NEW_SIGNUP_RESUME_STEP, firstName: draft.name, ...(invitedGroupId ? { groupId: invitedGroupId } : {}) });
    let taken = false;
    try {
      await waitForToken();
      const { data: auth } = await supabase.auth.getUser();
      const id = auth.user?.id;
      await saveName({ data: { name: draft.name } }).catch(() => undefined);
      await finishSetup().catch(err => console.error('New signup setup failed', err));
      if (id && draft.birthday) await supabase.from('profiles').update({ birthday: birthdayISO(draft.birthday) }).eq('id', id);
      if (id && draft.username) taken = (await savePickedUsername(() => supabase.from('profiles').update({ username: draft.username }).eq('id', id)).catch(() => 'saved' as const)) === 'taken';
      if (band === 'adult') await choosePrivacy({ data: { private: draft.isPrivate } }).catch(err => console.error('Privacy save failed', err));
      try { const tz = Intl.DateTimeFormat().resolvedOptions().timeZone; if (tz) await saveTz({ data: { timezone: tz } }); } catch { /* keeps default timezone */ }
      if (invitedGroupId) {
        await join({ data: { groupId: invitedGroupId } });
        clearPendingInvite();
        try { localStorage.setItem('active-group-id', invitedGroupId); } catch { /* storage unavailable */ }
      }
    } catch (err) {
      // Anything left unsaved is picked up by the first-open steps on the next app open.
      console.error('Saving signup choices failed', err);
    }
    setBusy(false);
    setUsernameTaken(taken);
    go(taken ? 'username' : 'photo');
  };

  const finish = async () => {
    setBusy(true);
    try { await avatar.savePending(); } catch { /* photo stays optional */ }
    clearSignupResume();
    try { localStorage.setItem('show-intro-paywall', '1'); } catch { /* storage unavailable */ }
    await navigate({ to: '/home', replace: true });
  };

  const noop = async () => undefined;
  const shell = (screen: React.ReactNode) => <div className="redesign-step3 new-first-open-shell">{screen}</div>;
  switch (draft.step) {
    case 'welcome': return shell(<WelcomeScreen onCreate={() => go('name')} onLogin={() => void navigate({ to: '/login' })} />);
    case 'name': return shell(<NameScreen progress={progress('name')} initial={draft.name} onBack={back} onSubmit={name => setDraft(d => ({ ...d, name, step: 'username', username: d.name === name ? d.username : null }))} />);
    case 'username': return shell(<PickUsernameScreen key={`${accountExists}-${usernameTaken}`} steps={[]} onComplete={noop} {...(accountExists ? {} : { onBack: back })} signup={{
      name: draft.name, initial: draft.username, initialTaken: usernameTaken, progress: progress('username'), check,
      submit: async username => {
        if (!accountExists) { setDraft(d => ({ ...d, username, step: 'birthday' })); return 'ok'; }
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) throw new Error('Please sign in again.');
        const result = await savePickedUsername(() => supabase.from('profiles').update({ username }).eq('id', auth.user.id));
        if (result === 'taken') return 'taken';
        setUsernameTaken(false); setDraft(d => ({ ...d, username, step: 'photo' })); return 'ok';
      },
    }} />);
    case 'birthday': return shell(<PickBirthdayScreen steps={[]} onBack={back} onComplete={noop} signup={{ initial: draft.birthday, progress: progress('birthday'), submit: birthday => setDraft(d => ({ ...d, birthday, step: nextSignupStep('birthday', ageBand(birthday, new Date())) })) }} />);
    case 'too-young': return shell(<TooYoungScreen onBack={() => go('birthday')} />);
    case 'teen': return shell(<TeenPrivateScreen progress={progress('teen')} onBack={back} onContinue={() => go('account')} />);
    case 'privacy': return shell(<PickPrivacyScreen steps={[]} onBack={back} onComplete={noop} signup={{ initial: draft.isPrivate, progress: progress('privacy'), submit: isPrivate => setDraft(d => ({ ...d, isPrivate, step: 'account' })) }} />);
    case 'account': return shell(<AccountScreen progress={progress('account')} onBack={back} busy={busy} state={account} onSubmit={(email, password) => void createAccount(email, password)} onLogInInstead={email => {
      try { localStorage.setItem('last-email', email); } catch { /* storage unavailable */ }
      void navigate({ to: '/login' });
    }} />);
    case 'photo': return shell(<>
      <PhotoScreen progress={progress('photo')} preview={avatar.preview} uploading={avatar.uploading} busy={busy} onPickLibrary={avatar.pick} onPickCamera={() => cameraInput.current?.click()} onSkip={() => void finish()} onDone={() => void finish()} />
      <input ref={avatar.input} type="file" accept="image/*" hidden onChange={avatar.onChange} />
      <input ref={cameraInput} type="file" accept="image/*" capture="user" hidden onChange={avatar.onChange} />
    </>);
  }
}
