import { useEffect, useState } from 'react';
import { Check, Link as LinkIcon, Lock, Share, Star, Users } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { getSignupCrews } from '@/lib/crew-onboarding.functions';
import { withoutCrew } from '@/lib/public-crew-join-cache';
import { joinPublicCrew, requestCrewJoin } from '@/lib/crew-join.functions';
import { CREW_STEP_SUB, crewStepTitle } from '@/lib/plan-setup-flow';
import { useLightStatusBar } from '../plan-setup/PlanSetupFlow';
import { publicCrewMeta } from '@/lib/public-crew';
import { CrewFaceTile } from '../CrewFaceTile';
import type { SignupCrew } from '@/lib/signup-crews';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { ProgressOverride } from '../FirstOpenProgress';
import { ContinueButton, SignupStep } from './NewSignupScreens';
import { inviteContinueLabel, pactDays, sampleCheckInName, type PactChoice } from '@/lib/new-signup';
import { loadContacts, sendInvite, type DeviceContact } from '@/lib/contacts';
import { shareLink } from '@/lib/share-link';
import { deviceToday, endDateForDays, pactDaysThrough } from '@/lib/pact-end-date';
import { PactEndDateCard, PactEndDateSheet } from '../PactEndDate';

export type SignupMethod = 'crew' | 'join' | 'solo';

export function MethodScreen({ progress, busy, skippedPlan = false, onPick, onJoined }: { progress: ProgressOverride; busy: boolean; skippedPlan?: boolean; onPick: (m: SignupMethod) => void; onJoined: (groupId: string) => void }) {
  const queryClient = useQueryClient();
  const query = useQuery({ queryKey: ['signup-crews'], queryFn: () => getSignupCrews(), staleTime: 30_000 });
  const ask = useServerFn(requestCrewJoin);
  const joinNow = useServerFn(joinPublicCrew);
  const [asking, setAsking] = useState<string | null>(null);
  const [requested, setRequested] = useState<string[]>([]);
  const crews = query.data?.crews ?? [];
  const hasRequest = requested.length > 0 || crews.some(crew => crew.requested);
  const request = async (crew: SignupCrew) => {
    if (asking || busy) return;
    setAsking(crew.id);
    try {
      if (crew.isPublic) {
        await joinNow({ data: { groupId: crew.id } });
        queryClient.setQueryData<{ crews: { id: string }[] }>(['find-crews'], old => withoutCrew(old, crew.id));
        void queryClient.invalidateQueries({ queryKey: ['find-crews'] });
        void queryClient.invalidateQueries({ queryKey: ['groups-today'] });
        onJoined(crew.id);
        return;
      }
      await ask({ data: { groupId: crew.id } });
      setRequested(ids => [...ids, crew.id]);
      queryClient.setQueryData<{ crews: SignupCrew[] }>(['signup-crews'], old => old ? { crews: old.crews.map(c => c.id === crew.id ? { ...c, requested: true } : c) } : old);
      void queryClient.invalidateQueries({ queryKey: ['find-crews'] });
    } catch (error) { toast.error(error instanceof Error ? error.message : "Couldn't ask right now. Try again."); }
    finally { setAsking(null); }
  };
  return <JoinCrewSignupScreen skippedPlan={skippedPlan} progress={progress} busy={busy || asking !== null} crews={crews} loading={query.isPending} error={query.isError} hasRequest={hasRequest} requested={requested} onRequest={crew => void request(crew)} onRetry={() => void query.refetch()} onPick={onPick} />;
}

export function JoinCrewSignupScreen({ progress, busy, crews, loading = false, error = false, hasRequest, requested = [], skippedPlan = false, onRequest, onRetry, onPick }: {
  progress: ProgressOverride; busy: boolean; crews: SignupCrew[]; loading?: boolean; error?: boolean; hasRequest: boolean; requested?: string[];
  /** They skipped planning their workouts and meals, so the heading drops its "Now". */
  skippedPlan?: boolean;
  onRequest: (crew: SignupCrew) => void; onRetry: () => void; onPick: (method: SignupMethod) => void;
}) {
  const empty = !loading && !error && crews.length === 0;
  useLightStatusBar();
  return <SignupStep dark progress={progress} className="new-signup-join" footer={<>
    <Button variant="ghost" disabled={busy} className={`new-signup-join-main${empty || hasRequest ? ' solid' : ''}`} onClick={() => onPick(hasRequest ? 'join' : 'crew')}>{hasRequest ? 'Continue' : 'Start my own crew'}</Button>
    {hasRequest ? null : <Button variant="ghost" disabled={busy} className="new-signup-text-button" onClick={() => onPick('solo')}>Skip for now</Button>}
  </>}>
    <h1 className="new-signup-wrap">{empty ? 'Start a crew' : crewStepTitle(skippedPlan)}</h1>
    <p>{empty ? 'People here notice when you skip.' : crews.some(crew => crew.isPublic) ? CREW_STEP_SUB : "People here notice when you skip. Ask to join and the crew's owner lets you in."}</p>
    {loading ? <div className="new-signup-crew-list" aria-label="Loading crews">{[0, 1, 2].map(n => <div key={n} className="new-signup-crew-card h-[88px] animate-pulse" />)}</div>
      : error ? <div className="new-signup-crew-empty"><p>Couldn't load crews. Try again.</p><Button variant="ghost" onClick={onRetry}>Try again</Button></div>
      : empty ? <div className="new-signup-crew-empty">No open crews right now. Start one and invite a friend or two. They join right away.</div>
      : <div className="new-signup-crew-list">{crews.map(crew => {
        const done = crew.requested || requested.includes(crew.id);
        return <div key={crew.id} className="new-signup-crew-card">
          <CrewFaceTile coverUrl={crew.coverUrl} members={crew.members} />
          <div className="new-signup-crew-copy"><strong title={crew.name}>{crew.name}</strong><span>{crew.isPublic ? publicCrewMeta(crew.memberCount) : `${crew.memberCount} members · ${crew.daysPerWeek === 7 ? 'daily' : `${crew.daysPerWeek}x a week`}`}</span><small>{crew.recentCheckIns} check-ins this week</small></div>
          {crew.isPublic
            ? <Button variant="ghost" className="new-signup-crew-ask new-signup-crew-join" disabled={busy} onClick={() => onRequest(crew)}>Join</Button>
            : <Button variant="ghost" className="new-signup-crew-ask" disabled={done || busy} onClick={() => onRequest(crew)}>{done ? 'Requested' : 'Ask to join'}</Button>}
        </div>;
      })}</div>}
  </SignupStep>;
}

export type CrewDetails = { name: string; about: string; goal: string };
export function CrewNameScreen({ progress, initial, busy, onBack, onSubmit }: { progress: ProgressOverride; initial: CrewDetails; busy: boolean; onBack: () => void; onSubmit: (d: CrewDetails) => void }) {
  const [d, setD] = useState(initial);
  const ok = d.name.trim().length > 0 && !busy;
  return <SignupStep progress={progress} onBack={onBack} footer={<ContinueButton disabled={!ok} busy={busy} onClick={() => ok && onSubmit({ name: d.name.trim(), about: d.about.trim(), goal: d.goal.trim() })} />}>
    <h1 className="new-signup-wrap">Name your crew</h1>
    <p>Everyone in it sets their own goal. You can add yours here or later.</p>
    <input aria-label="Crew name" className="new-signup-field new-signup-crew-name" placeholder="Crew name" maxLength={80} value={d.name} onChange={e => setD({ ...d, name: e.target.value })} />
    <label className="new-signup-label" htmlFor="signup-crew-about">WHAT'S IT ABOUT? <span className="new-signup-optional">Optional</span></label>
    <textarea id="signup-crew-about" className="new-signup-field new-signup-textarea" placeholder="Shows on your crew card in Find a crew" maxLength={120} value={d.about} onChange={e => setD({ ...d, about: e.target.value })} />
    <label className="new-signup-label" htmlFor="signup-crew-goal">YOUR GOAL IN THIS CREW <span className="new-signup-optional">Optional</span></label>
    <input id="signup-crew-goal" className="new-signup-field" placeholder='Like "Bench 185 by spring"' maxLength={80} value={d.goal} onChange={e => setD({ ...d, goal: e.target.value })} />
    <div className="new-signup-note"><Lock size={16} aria-hidden="true" /><span>Private crew. Anyone can find it, only members see inside. You run it, so you approve people who ask to join. Friends you invite join right away.</span></div>
  </SignupStep>;
}

const PACTS = [{ val: 30, sub: '1 month' }, { val: 60, sub: '2 months' }, { val: 90, sub: '3 months' }] as const;
export function PactScreen({ progress, initial, initialCustom, busy, onBack, onSubmit }: { progress: ProgressOverride; initial: PactChoice; initialCustom: string; busy: boolean; onBack: () => void; onSubmit: (choice: PactChoice, custom: string, days: number, endDate: string | null) => void }) {
  const [today] = useState(() => deviceToday());
  const [choice, setChoice] = useState<PactChoice>(initial);
  // A saved custom length (signup resume) shows as the matching end date.
  const [endDate, setEndDate] = useState<string | null>(() => {
    const d = initial === 'custom' ? pactDays('custom', initialCustom) : null;
    return d !== null && d > 1 ? endDateForDays(today, d) : null;
  });
  const [sheet, setSheet] = useState(false);
  const days = choice === 'custom' ? (endDate ? pactDaysThrough(today, endDate) : null) : choice;
  return <SignupStep progress={progress} onBack={onBack} footer={<ContinueButton disabled={days === null || busy} busy={busy} onClick={() => days !== null && onSubmit(choice, String(days), days, choice === 'custom' ? endDate : null)} />}>
    <h1 className="new-signup-wrap">How long is your pact?</h1>
    <p>We recommend 30 days to build a lasting habit.</p>
    <div className="new-signup-pacts" role="radiogroup" aria-label="Pact length">{PACTS.map(p =>
      <button key={p.val} type="button" role="radio" aria-checked={choice === p.val} className={`new-signup-pact${choice === p.val ? ' selected' : ''}`} onClick={() => { setChoice(p.val); setEndDate(null); }}>
        <strong>{p.val} days</strong><small>{p.sub}</small>{p.val === 30 && <em>Recommended</em>}
      </button>)}
    </div>
    <PactEndDateCard today={today} endDate={choice === 'custom' ? endDate : null} onOpen={() => setSheet(true)} />
    <PactEndDateSheet open={sheet} onOpenChange={setSheet} today={today} endDate={choice === 'custom' ? endDate : null} onSet={iso => { setEndDate(iso); setChoice('custom'); }} />
  </SignupStep>;
}

/** Copied from classic CompanyStep (wording unchanged); classic keeps its own copy. */
const EARLY_MEMBER_REVIEWS = [
  {
    name: "Marcus",
    date: "June 28, 2026",
    stars: 5,
    text: "Been trying to stay consistent with workouts for years. Something about my group seeing when I miss a day just… works. Two weeks in and I haven't skipped once.",
  },
  {
    name: "Priya",
    date: "July 1, 2026",
    stars: 4,
    text: "Really solid app. Wish there were a few more filter options for the check-in videos, but the group accountability piece is exactly what I needed.",
  },
  {
    name: "DJ",
    date: "July 4, 2026",
    stars: 5,
    text: "My roommate and I started a group as a joke and now we're both 3 weeks into actually working out consistently for the first time ever. Didn't expect that.",
  },
] as const;

export function MembersSayScreen({ progress, onBack, onContinue }: { progress: ProgressOverride; onBack: () => void; onContinue: () => void }) {
  return <SignupStep progress={progress} onBack={onBack} footer={<ContinueButton onClick={onContinue} />}>
    <h1 className="new-signup-wrap">What early members are saying</h1>
    <div className="new-signup-reviews">{EARLY_MEMBER_REVIEWS.map(r =>
      <div key={r.name} className="new-signup-review">
        <div className="new-signup-review-head">
          <span className="new-signup-stars" aria-label={`${r.stars} out of 5 stars`}>{[0, 1, 2, 3, 4].map(i => <Star key={i} size={16} fill={i < r.stars ? '#E9B949' : 'none'} stroke={i < r.stars ? '#E9B949' : '#D6D0C4'} aria-hidden="true" />)}</span>
          <span>{r.name}, {r.date}</span>
        </div>
        <p>{r.text}</p>
      </div>)}
    </div>
  </SignupStep>;
}

const INVITE_TEXT = 'Accept your invite to my Pactara crew!';
export function InviteFriendsScreen({ progress, crewName, link, invited, onInvited, onBack, onContinue }: { progress: ProgressOverride; crewName: string; link: string; invited: string[]; onInvited: (contact: DeviceContact) => void; onBack: () => void; onContinue: () => void }) {
  const [contacts, setContacts] = useState<DeviceContact[] | null>(null);
  useEffect(() => {
    // Only a real device address book is shown; on the web or without permission the section stays out.
    let live = true;
    void loadContacts().then(r => { if (live && r.status === 'ok') setContacts(r.contacts.filter(c => c.phone || c.email)); });
    return () => { live = false; };
  }, []);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); toast.success('Invite link copied'); } catch { toast.error('Could not copy invite link'); }
  };
  const share = async () => {
    const out = await shareLink({ title: `Join ${crewName} on Pactara`, text: INVITE_TEXT, url: link });
    if (out === 'copied') toast.success('Invite link copied');
    if (out === 'failed') toast.error('Could not share the invite link');
  };
  const invite = async (c: DeviceContact) => {
    const res = await sendInvite(c, `${INVITE_TEXT} ${link}`);
    if (res.ok) onInvited(c); else toast.error(res.reason);
  };
  const count = invited.length;
  return <SignupStep progress={progress} onBack={onBack} footer={<>
    <ContinueButton onClick={onContinue}>{inviteContinueLabel(count)}</ContinueButton>
  </>}>
    <h1 className="new-signup-wrap">Invite friends to {crewName}</h1>
    <p>Anyone you invite joins right away. No approval needed.</p>
    <div className="new-signup-invite-pills">
      <Button className="new-signup-pill" onClick={() => void copy()}><LinkIcon size={18} aria-hidden="true" />Copy link</Button>
      <Button className="new-signup-pill" onClick={() => void share()}><Share size={18} aria-hidden="true" />Share</Button>
    </div>
    {contacts && contacts.length > 0 && <>
      <div className="new-signup-label new-signup-section">FROM YOUR CONTACTS</div>
      <ul className="new-signup-contacts">{contacts.map(c => {
        const done = invited.includes(c.id);
        return <li key={c.id}>
          <span className="new-signup-contact-avatar" aria-hidden="true">{c.photo ? <img src={c.photo} alt="" /> : c.name.slice(0, 1).toUpperCase()}</span>
          <span className="new-signup-contact-name">{c.name}<small>{c.phone ?? c.email}</small></span>
          <Button className={`new-signup-invite-pill${done ? ' done' : ''}`} disabled={done} onClick={() => void invite(c)}>{done ? <><Check size={14} aria-hidden="true" />Invited</> : 'Invite'}</Button>
        </li>;
      })}</ul>
    </>}
  </SignupStep>;
}

export function NotifyScreen({ progress, crewName, invitedNames, busy, onBack, onAllow, onSkip }: { progress: ProgressOverride; crewName: string; invitedNames: string[]; busy: boolean; onBack: () => void; onAllow: () => void; onSkip: () => void }) {
  const first = sampleCheckInName(invitedNames);
  const rows = [
    { time: 'now', text: `${first} just checked in. 1 of 3 in today.` },
    { time: '2m ago', text: 'Sam cheered your check-in 🔥' },
    { time: '9:00 PM', text: "2 of 3 are in. Don't break the streak." },
  ];
  return <SignupStep progress={progress} onBack={busy ? undefined : onBack} className="new-signup-notify" footer={<>
    <ContinueButton busy={busy} disabled={busy} onClick={onAllow}>Turn on notifications</ContinueButton>
    <Button variant="ghost" className="new-signup-text-button" disabled={busy} onClick={onSkip}>Not now</Button>
  </>}>
    <h1 className="new-signup-wrap">Know the moment your crew checks in</h1>
    <p>Real accountability happens in real time. Don't miss a beat.</p>
    <div className="new-signup-notify-card" aria-label="Sample notifications">{rows.map(r =>
      <div key={r.time} className="new-signup-notify-row">
        <span className="new-signup-notify-tile" aria-hidden="true">P</span>
        <div><div className="new-signup-notify-meta"><strong>{crewName}</strong> · {r.time}</div><div>{r.text}</div></div>
      </div>)}
    </div>
    <div className="new-signup-teen-note">You can change this in Settings any time.</div>
  </SignupStep>;
}
