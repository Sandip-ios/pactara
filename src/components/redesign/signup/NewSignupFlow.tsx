import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useServerFn } from '@tanstack/react-start';
import { supabase } from '@/integrations/supabase/client';
import { useAvatarPicker } from '@/components/profile/use-avatar-picker';
import { clearPendingInvite, getPendingInvite } from '@/lib/pending-invite';
import { clearSignupResume, getSignupResume, saveSignupResume, type SignupResume } from '@/lib/signup-resume';
import { createEmailAccount } from '@/lib/new-signup-account';
import { quizSetupFinished } from '@/hooks/use-quiz-first-open';
import { finishQuizSetup } from '@/lib/quiz/quiz.functions';
import { birthdayISO, type BirthdayParts } from '@/lib/birthday';
import { savePickedUsername } from '@/lib/first-open';
import { chooseProfilePrivacy } from '@/lib/follows.functions';
import { createGroupForUser, joinGroupById, renameGroup, setMyName, updateGroupCommitment } from '@/lib/groups.functions';
import { saveMyTimezone } from '@/lib/daily-posts.functions';
import { checkSignupUsername, finishNewSignupSetup, saveSignupCrewDetails, signNewSignupCrew } from '@/lib/new-signup.functions';
import { inviteLinkFor } from '@/components/groups/GroupOverflowMenu';
import { usePushPermission } from '@/lib/use-push-permission';
import { ageBand, nextSignupStep, previousSignupStep, quizSetupProgress, quizSetupSteps, resumeSignupStep, resumeStepKey, signupErrorKind, signupProgress, signupProgressPercent, type AgeBand, type NewSignupStep, type PactChoice, type SignupPath } from '@/lib/new-signup';
import { PickUsernameScreen } from '../PickUsernameScreen';
import { PickBirthdayScreen } from '../PickBirthdayScreen';
import { PickPrivacyScreen } from '../PickPrivacyScreen';
import { CrewNameScreen, InviteFriendsScreen, MembersSayScreen, MethodScreen, NotifyScreen, PactScreen, type SignupMethod } from './NewCrewSignupScreens';
import { AccountScreen, NameScreen, PhotoScreen, TeenPrivateScreen, TooYoungScreen, type AccountState } from './NewSignupScreens';
import { WelcomePage } from '@/components/welcome/WelcomePage';
import { rememberLastEmail } from '@/lib/last-email';
import { PlanSetupSignedIn } from '../plan-setup/PlanSetupSignedIn';
import '../first-open.css';
import './new-signup.css';

type Draft = { step: NewSignupStep; name: string; username: string | null; birthday: BirthdayParts | null; isPrivate: boolean };
const DRAFT_KEY = 'new-signup-draft';
const EMPTY: Draft = { step: 'welcome', name: '', username: null, birthday: null, isPrivate: true };
/** Start a crew progress, kept per device after the account exists so a reopened app resumes with the same crew. */
type CrewDraft = { id: string; created: boolean; name: string; about: string; goal: string; pact: PactChoice; custom: string; invited: { id: string; name: string }[] };
const CREW_KEY = 'new-signup-crew';
const newCrew = (): CrewDraft => ({ id: crypto.randomUUID(), created: false, name: '', about: '', goal: '', pact: 30, custom: '', invited: [] });
function readCrew(): CrewDraft | null {
  try { const raw = localStorage.getItem(CREW_KEY); return raw ? { ...newCrew(), ...(JSON.parse(raw) as Partial<CrewDraft>) } : null; } catch { return null; }
}
const clearCrew = () => { try { localStorage.removeItem(CREW_KEY); } catch { /* storage unavailable */ } };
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
  const createCrew = useServerFn(createGroupForUser);
  const renameCrew = useServerFn(renameGroup);
  const updatePact = useServerFn(updateGroupCommitment);
  const saveCrewDetails = useServerFn(saveSignupCrewDetails);
  const signCrew = useServerFn(signNewSignupCrew);
  const push = usePushPermission();
  const [invitedGroupId, setInvitedGroupId] = useState<string | null>(() => (typeof window === 'undefined' ? null : getPendingInvite()));
  const [crew, setCrewState] = useState<CrewDraft | null>(null);
  const setCrew = (next: CrewDraft) => { setCrewState(next); try { localStorage.setItem(CREW_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ } };
  /** Set for an account made on the public quiz: only the steps it still needs. */
  const [quiz, setQuiz] = useState<SignupResume['quiz'] | null>(null);
  const queryClient = useQueryClient();
  const finishQuiz = useServerFn(finishQuizSetup);
  const path: SignupPath = invitedGroupId && !quiz ? 'invited' : 'crew';
  const [planSkipped, setPlanSkipped] = useState(false);
  /** Where the big photo sat on the photo step, so the handoff can shrink it into place. */
  const [photoRect, setPhotoRect] = useState<DOMRect | null>(null);

  useEffect(() => {
    // Closing the app after the account exists resumes on the saved step.
    const resume = getSignupResume();
    const savedCrew = readCrew();
    const quizStep = resume?.quiz ? quizSetupSteps(resume.quiz.adult).find(s => resume.step === resumeStepKey(s)) : undefined;
    const step = resumeSignupStep(resume?.step, !!savedCrew?.created) ?? quizStep;
    if (resume && step) {
      void supabase.auth.getSession().then(({ data }) => {
        if (data.session) {
          setAccountExists(true);
          if (resume.quiz) { const q = resume.quiz; setQuiz(q); setDraft(d => ({ ...d, username: q.username })); }
          if (resume.groupId) setInvitedGroupId(resume.groupId);
          if (savedCrew) setCrewState(savedCrew);
          if (resume.planSkipped) setPlanSkipped(true);
          setDraft(d => ({ ...d, name: resume.firstName ?? d.name, step }));
        } else { clearSignupResume(); clearCrew(); }
        setReady(true);
      });
      return;
    }
    const saved = readDraft();
    setDraft(PRE_ACCOUNT.includes(saved.step) ? saved : { ...saved, step: 'welcome' });
    setReady(true);
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (accountExists) {
      if (quiz || resumeSignupStep(resumeStepKey(draft.step), true)) saveSignupResume({ step: resumeStepKey(draft.step), firstName: draft.name, ...(quiz ? { quiz: { ...quiz, username: draft.username } } : {}), ...(invitedGroupId ? { groupId: invitedGroupId } : {}), ...(planSkipped ? { planSkipped: true } : {}) });
      return;
    }
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage unavailable */ }
  }, [draft, ready, accountExists, invitedGroupId, planSkipped, quiz]);

  if (!ready) return <div className="redesign-step3 new-first-open-shell" />;
  const band: AgeBand | null = draft.birthday ? ageBand(draft.birthday, new Date()) : null;
  const go = (step: NewSignupStep) => setDraft(d => ({ ...d, step }));
  const back = () => go(previousSignupStep(draft.step, band, path));
  const progress = (step: NewSignupStep) => (quiz ? { ...quizSetupProgress(step, quiz.adult), label: 'Signup progress' } : { ...signupProgress(step, band, path), percent: signupProgressPercent(step, band, path), label: 'Signup progress' });
  const check = async (candidate: string) => (quiz && candidate === draft.username) || (await checkName({ data: { candidate } })).available;

  const createAccount = async (email: string, password: string) => {
    if (busy) return;
    setBusy(true);
    setAccount(a => ({ ...a, offline: false, error: null }));
    try {
      await createEmailAccount(supabase.auth, { email, password, data: { name: draft.name } });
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
    rememberLastEmail(email);
    try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* storage unavailable */ }
    saveSignupResume({ step: resumeStepKey('photo'), firstName: draft.name, ...(invitedGroupId ? { groupId: invitedGroupId } : {}) });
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

  /** Leaves the signup for good: Home (optionally on a crew) or Find a crew. */
  const leave = async (to: '/home' | '/crews', groupId?: string) => {
    setBusy(true);
    if (quiz) {
      // Without this the first steps would come back on the next open.
      try { await finishQuiz(); } catch { toast.error('Something went wrong. Please try again.'); setBusy(false); return; }
      quizSetupFinished(queryClient);
    }
    clearSignupResume();
    clearCrew();
    try {
      localStorage.setItem('show-intro-paywall', '1');
      if (groupId) localStorage.setItem('active-group-id', groupId);
    } catch { /* storage unavailable */ }
    await navigate({ to, replace: true });
  };
  const finishPhoto = async () => {
    setBusy(true);
    try { await avatar.savePending(); } catch { /* photo stays optional */ }
    setBusy(false);
    // The quiz already gave them their plan.
    if (quiz) { go('method'); return; }
    // Everyone plans their workouts and meals next; the round photo travels into that screen.
    setPhotoRect(document.querySelector('.new-signup-photo, .new-signup-avatar')?.getBoundingClientRect() ?? null);
    go('plan');
  };
  /** After the plan (or its skip): invitees already joined their crew; everyone else sees the crew step. */
  const afterPlan = async (skipped: boolean) => {
    const next = nextSignupStep('plan', band, path);
    if (next === 'plan') { await leave('/home'); return; }
    setPlanSkipped(skipped);
    go(next);
  };
  const pickMethod = (m: SignupMethod) => {
    if (m === 'crew') { if (!crew) setCrew(newCrew()); go('crew-name'); }
    // A join request does not wait for approval or send signup into discovery.
    else void leave('/home');
  };
  const run = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try { await work(); } catch (err) { console.error('Crew setup failed', err); toast.error(err instanceof Error && err.message ? err.message : 'Something went wrong. Please try again.'); }
    finally { setBusy(false); }
  };
  const submitCrewName = (d: { name: string; about: string; goal: string }) => void run(async () => {
    const current = crew ?? newCrew();
    if (current.created) {
      if (d.name !== current.name) await renameCrew({ data: { groupId: current.id, name: d.name } });
      await saveCrewDetails({ data: { groupId: current.id, about: d.about, goal: d.goal } });
    }
    setCrew({ ...current, ...d });
    go('pact');
  });
  const submitPact = (pact: PactChoice, custom: string, days: number, endDate: string | null) => void run(async () => {
    const current = crew ?? newCrew();
    if (current.created) {
      await updatePact({ data: { groupId: current.id, durationDays: days, frequency: 'daily', daysPerWeek: 7, ...(endDate ? { endDate } : {}) } });
    } else {
      // The crew id is fixed for this signup, so a retry after a lost reply cannot make a second crew.
      try { await createCrew({ data: { id: current.id, name: current.name, emoji: '🔥', durationDays: days, frequency: 'daily', daysPerWeek: 7, kind: 'group', ...(endDate ? { endDate } : {}) } }); }
      catch (err) { if (!(err instanceof Error && /duplicate key/i.test(err.message))) throw err; }
      if (current.about || current.goal) await saveCrewDetails({ data: { groupId: current.id, about: current.about, goal: current.goal } }).catch(e => console.error('Crew details save failed', e));
    }
    await signCrew({ data: { groupId: current.id } });
    setCrew({ ...current, created: true, pact, custom });
    go('members');
  });
  const finishNotifications = (allow: boolean) => void run(async () => {
    if (!crew) return;
    if (allow) await push.request().catch(() => undefined);
    // Also covers a signup that was saved before automatic signing shipped.
    await signCrew({ data: { groupId: crew.id } });
    await leave('/home', crew.id);
  });

  const noop = async () => undefined;
  const shell = (screen: React.ReactNode) => <div className="redesign-step3 new-first-open-shell">{screen}</div>;
  switch (draft.step) {
    case 'welcome': return shell(<WelcomePage variant="app" onStart={() => go('name')} />);
    case 'name': return shell(<NameScreen progress={progress('name')} initial={draft.name} onBack={back} onSubmit={name => setDraft(d => ({ ...d, name, step: 'username', username: d.name === name ? d.username : null }))} />);
    case 'username': return shell(<PickUsernameScreen key={`${accountExists}-${usernameTaken}`} steps={[]} onComplete={noop} {...(accountExists ? {} : { onBack: back })} signup={{
      name: draft.name, initial: draft.username, initialTaken: usernameTaken, progress: progress('username'), check,
      submit: async username => {
        if (!accountExists) { setDraft(d => ({ ...d, username, step: 'birthday' })); return 'ok'; }
        const { data: auth } = await supabase.auth.getUser();
        if (!auth.user) throw new Error('Please sign in again.');
        const result = await savePickedUsername(() => supabase.from('profiles').update({ username }).eq('id', auth.user.id));
        if (result === 'taken') return 'taken';
        setUsernameTaken(false); setDraft(d => ({ ...d, username, step: quiz?.adult ? 'privacy' : 'photo' })); return 'ok';
      },
    }} />);
    case 'birthday': return shell(<PickBirthdayScreen steps={[]} onBack={back} onComplete={noop} signup={{ initial: draft.birthday, progress: progress('birthday'), submit: birthday => setDraft(d => ({ ...d, birthday, step: nextSignupStep('birthday', ageBand(birthday, new Date())) })) }} />);
    case 'too-young': return shell(<TooYoungScreen onBack={() => go('birthday')} />);
    case 'teen': return shell(<TeenPrivateScreen progress={progress('teen')} onBack={back} onContinue={() => go('account')} />);
    case 'privacy': if (quiz) return shell(<PickPrivacyScreen steps={[]} onBack={() => go('username')} onComplete={noop} signup={{ initial: draft.isPrivate, progress: progress('privacy'), submit: isPrivate => void run(async () => {
      await choosePrivacy({ data: { private: isPrivate } });
      setDraft(d => ({ ...d, isPrivate, step: 'photo' }));
    }) }} />);
      return shell(<PickPrivacyScreen steps={[]} onBack={back} onComplete={noop} signup={{ initial: draft.isPrivate, progress: progress('privacy'), submit: isPrivate => setDraft(d => ({ ...d, isPrivate, step: 'account' })) }} />);
    case 'account': return shell(<AccountScreen progress={progress('account')} onBack={back} busy={busy} state={account} onSubmit={(email, password) => void createAccount(email, password)} onLogInInstead={email => {
      rememberLastEmail(email);
      void navigate({ to: '/login' });
    }} />);
    case 'photo': return shell(<>
      <PhotoScreen progress={progress('photo')} preview={avatar.preview} uploading={avatar.uploading} busy={busy} onPickLibrary={avatar.pick} onPickCamera={() => cameraInput.current?.click()} onSkip={() => void finishPhoto()} onDone={() => void finishPhoto()} />
      <input ref={avatar.input} type="file" accept="image/*" hidden onChange={avatar.onChange} />
      <input ref={cameraInput} type="file" accept="image/*" capture="user" hidden onChange={avatar.onChange} />
    </>);
    case 'plan': return shell(<PlanSetupSignedIn entry="signup" toFeed={path === 'invited'} fromRect={photoRect} preview={avatar.preview} fallbackName={draft.name} fallbackTeen={band === 'teen'} onSkip={() => void afterPlan(true)} onFinish={() => afterPlan(false)} />);
    case 'method': return shell(<MethodScreen skippedPlan={planSkipped} progress={progress('method')} busy={busy} onPick={pickMethod} onJoined={groupId => void leave('/home', groupId)} />);
    case 'crew-name': return shell(<CrewNameScreen progress={progress('crew-name')} busy={busy} initial={{ name: crew?.name ?? '', about: crew?.about ?? '', goal: crew?.goal ?? '' }} onBack={back} onSubmit={submitCrewName} />);
    case 'pact': return shell(<PactScreen progress={progress('pact')} busy={busy} initial={crew?.pact ?? 30} initialCustom={crew?.custom ?? ''} onBack={back} onSubmit={submitPact} />);
    case 'members': return shell(<MembersSayScreen progress={progress('members')} onBack={back} onContinue={() => go('invite')} />);
    case 'invite': return crew ? shell(<InviteFriendsScreen progress={progress('invite')} crewName={crew.name} link={inviteLinkFor(crew.id)} invited={crew.invited.map(i => i.id)} onInvited={c => setCrew({ ...crew, invited: [...crew.invited.filter(i => i.id !== c.id), { id: c.id, name: c.name }] })} onBack={back} onContinue={() => go('notify')} />) : null;
    case 'notify': return crew ? shell(<NotifyScreen progress={progress('notify')} crewName={crew.name} invitedNames={crew.invited.map(i => i.name)} busy={busy} onBack={back} onAllow={() => finishNotifications(true)} onSkip={() => finishNotifications(false)} />) : null;
  }
}
