import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { ChevronDown, ChevronLeft, Eye, EyeOff } from "lucide-react";
import { NewConfirmSheet } from "@/components/redesign/NewConfirmSheet";
import { birthdayISO, birthdayMonths, type BirthdayParts } from "@/lib/birthday";
import { ageBand, showPasswordError, signupErrorKind, validSignupEmail, validSignupPassword } from "@/lib/new-signup";
import { createEmailAccount } from "@/lib/new-signup-account";
import { photoUrl, photoX } from "@/lib/plan-setup-flow";
import { endQuizSession, quizAuth, quizToken, tooManyTries } from "@/lib/quiz/quiz-auth";
import { cleanName, saveTitle } from "@/lib/quiz/quiz-flow";
import { mealThumb } from "@/lib/quiz/quiz-photos";
import { saveQuizPlan } from "@/lib/quiz/quiz.functions";
import type { QuizInput, QuizSaveResult, QuizWeek } from "@/lib/quiz/quiz-types";
import type { Utm } from "@/lib/quiz/quiz-visitor";
import { replaceTitle } from "@/lib/quiz/saved-plan-copy";
import { QuizLogo } from "./QuizLogo";

type Fields = { mode: "create" | "login"; email: string; password: string; birthday: string };
const EMPTY: Fields = { mode: "create", email: "", password: "", birthday: "" };
/** What they typed, while this page is open only (Terms and back). Never written to the device. */
let typed: Fields = EMPTY;

const partsOf = (iso: string): BirthdayParts | null => {
  const [year, month, day] = iso.split("-").map(Number);
  return year && month && day ? { year, month, day } : null;
};
const pretty = (b: BirthdayParts) => `${birthdayMonths[b.month - 1]} ${b.day}, ${b.year}`;

export function QuizSave({ name, week, input, utm, onBack, onTooYoung, onAccount, onSaved }: {
  name: string; week: QuizWeek; input: QuizInput; utm: Utm; onBack: () => void; onTooYoung: () => void;
  onAccount: (how: "created" | "login") => void; onSaved: (r: Extract<QuizSaveResult, { status: "saved" }>, email: string) => void;
}) {
  const save = useServerFn(saveQuizPlan);
  const id = useId();
  const [f, setFields] = useState(typed);
  const [show, setShow] = useState(false);
  const [left, setLeft] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [used, setUsed] = useState<string | null>(null);
  const [error, setError] = useState<ReactNode>(null);
  /** Signed in, but the plan isn't stored yet: only saving is tried again. */
  const [retry, setRetry] = useState(false);
  const [askBirthday, setAskBirthday] = useState(false);
  const [conflict, setConflict] = useState<string[] | null>(null);
  const [kept, setKept] = useState(false);
  const alive = useRef(true);
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const set = (patch: Partial<Fields>) => { setFields((x) => (typed = { ...x, ...patch })); setError(null); setKept(false); };

  const login = f.mode === "login";
  const birthday = partsOf(f.birthday);
  const email = f.email.trim();
  const emailUsed = !login && used !== null && email.toLowerCase() === used;
  const badEmail = tried && !validSignupEmail(email);
  const short = !login && showPasswordError(f.password, left || tried);
  const noPassword = tried && !f.password;
  const needsBirthday = !login || askBirthday;
  const noBirthday = tried && needsBirthday && !birthday;

  const store = async (replace: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const r = await save({ data: { token: await quizToken(), input, utm, replace, ...(birthday && needsBirthday ? { birthday: birthdayISO(birthday) } : {}), ...(timezone ? { timezone } : {}) } });
      if (!alive.current) return;
      if (r.status === "conflict") setConflict(r.names);
      else if (r.status === "birthday") { setAskBirthday(true); setRetry(true); setTried(false); setError("Add your birthday to finish."); }
      else {
        typed = EMPTY;
        await endQuizSession();
        onSaved(r, email);
        return;
      }
    } catch {
      if (!alive.current) return;
      setConflict(null);
      setRetry(true);
      setError(login ? "You're logged in, but your plan didn't save. Try again." : "Your account is ready, but your plan didn't save. Try again.");
    }
    setBusy(false);
  };
  const submit = async () => {
    if (busy) return;
    setTried(true);
    if (retry) { if (needsBirthday && !birthday) return; if (askBirthday && birthday && ageBand(birthday, new Date()) === "under13") return onTooYoung(); return void store(false); }
    if (!validSignupEmail(email) || !f.password || emailUsed) return;
    if (!login) {
      if (!validSignupPassword(f.password) || !birthday) return;
      // Nothing leaves the phone for someone under 13.
      if (ageBand(birthday, new Date()) === "under13") return onTooYoung();
    }
    setBusy(true);
    setError(null);
    try {
      if (login) {
        const { error: refused } = await quizAuth().signInWithPassword({ email, password: f.password });
        if (refused) throw refused;
      } else await createEmailAccount(quizAuth(), { email, password: f.password, data: { name: cleanName(name), signup: "quiz" } });
    } catch (e) {
      if (!alive.current) return;
      const kind = signupErrorKind(e, navigator.onLine);
      if (kind === "email-used") setUsed(email.toLowerCase());
      else setError(kind === "offline" ? <><b>No internet connection</b><br />Nothing was lost. Try again when you're back online.</>
        : tooManyTries(e) ? "Too many tries. Wait a few minutes and try again."
        : login && e instanceof Error ? e.message : "Something went wrong. Please try again.");
      setBusy(false);
      return;
    }
    onAccount(login ? "login" : "created");
    await store(false);
  };
  const keep = () => {
    setConflict(null);
    setKept(true);
    setBusy(false);
    setRetry(false);
    void endQuizSession();
  };
  const back = () => { if (!busy) { if (retry) void endQuizSession(); onBack(); } };
  const w = week.workouts, m = week.meals;
  const button = retry ? (busy ? "Saving" : "Save my plan") : login ? (busy ? "Logging in" : "Log in and save") : busy ? "Creating account" : "Create account";
  return <div className="qz-light white"><main className="qz-col qz-plain qz-save">
    <div className="qz-plain-top"><button type="button" className="qz-back" aria-label="Back" onClick={back}><ChevronLeft aria-hidden="true" /></button><QuizLogo /></div>
    <h1>{saveTitle(name)}</h1>
    <div className="qz-what">
      <span className="qz-what-photos" aria-hidden="true">
        {w ? <img src={photoUrl(w.photo)} alt="" width={50} height={50} style={{ objectPosition: `${photoX(w.photo)}% ${w.photo === "band" ? 50 : 18}%` }} /> : null}
        {m?.photo ? <img src={mealThumb(m.photo)} alt="" width={50} height={50} /> : null}
      </span>
      <span>{w ? <strong>{w.title}</strong> : null}{m ? <strong>{m.title} meals</strong> : null}</span>
    </div>
    <form noValidate onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      {retry ? null : <>
        <label htmlFor={`${id}-email`}>Email</label>
        <input id={`${id}-email`} name="email" className="qz-field" type="email" inputMode="email" autoComplete={login ? "username" : "email"} autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={254}
          value={f.email} disabled={busy} aria-invalid={badEmail || emailUsed} aria-describedby={badEmail || emailUsed ? `${id}-email-error` : undefined} onChange={(e) => set({ email: e.target.value })} />
        {emailUsed ? <p id={`${id}-email-error`} className="qz-error" role="alert">There's already an account with this email. <button type="button" className="qz-link" onClick={() => { set({ mode: "login" }); setTried(false); }}>Log in instead</button></p>
          : badEmail ? <p id={`${id}-email-error`} className="qz-error" role="alert">Enter a valid email address.</p> : null}
        <label htmlFor={`${id}-password`}>Password</label>
        <div className="qz-secret">
          <input id={`${id}-password`} name="password" className="qz-field" type={show ? "text" : "password"} autoComplete={login ? "current-password" : "new-password"} value={f.password} disabled={busy}
            aria-invalid={short || noPassword} aria-describedby={short || noPassword ? `${id}-password-error` : undefined} onChange={(e) => set({ password: e.target.value })} onBlur={() => setLeft(true)} />
          <button type="button" aria-label={show ? "Hide password" : "Show password"} onClick={() => setShow((v) => !v)}>{show ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}</button>
        </div>
        {short || noPassword ? <p id={`${id}-password-error`} className="qz-error" role="alert">{login ? "Enter your password." : "Use at least 8 characters."}</p> : null}
        {login ? <Link to="/forgot-password" className="qz-text qz-forgot">Forgot password?</Link> : null}
      </>}
      {(retry ? askBirthday : needsBirthday) ? <>
        <label htmlFor={`${id}-birthday`}>Birthday</label>
        {/* The phone's own date picker lies over the text, so the date reads the same on every phone. */}
        <div className="qz-field qz-date" data-empty={!birthday} aria-invalid={noBirthday}>
          <span aria-hidden="true">{birthday ? pretty(birthday) : "Pick your birthday"}</span><ChevronDown aria-hidden="true" />
          <input ref={picker} id={`${id}-birthday`} name="bday" type="date" autoComplete="bday" min={`${new Date().getFullYear() - 100}-01-01`} max={birthdayISO({ year: new Date().getFullYear(), month: new Date().getMonth() + 1, day: new Date().getDate() })}
            value={f.birthday} disabled={busy} aria-invalid={noBirthday} aria-describedby={`${id}-birthday-note`} onClick={() => { try { picker.current?.showPicker(); } catch { /* it opens by itself */ } }} onChange={(e) => set({ birthday: e.target.value })} />
        </div>
        {noBirthday ? <p className="qz-error" role="alert">Pick your birthday.</p> : null}
        <p id={`${id}-birthday-note`} className="qz-field-note">This never shows on your profile.</p>
      </> : null}
      {error ? <p className="qz-error" role="alert">{error}</p> : null}
      {kept ? <p className="qz-field-note" role="status">You kept your current plan. Nothing was saved.</p> : null}
      <button type="submit" className="qz-primary" disabled={busy || emailUsed} aria-busy={busy}>{button}</button>
    </form>
    {retry ? null : <>
      {login ? null : <p className="qz-small qz-terms">By continuing you agree to the <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.</p>}
      <p className="qz-other">{login ? "New here? " : "Have an account? "}<button type="button" className="qz-link" disabled={busy} onClick={() => { set({ mode: login ? "create" : "login" }); setTried(false); setLeft(false); setAskBirthday(false); }}>{login ? "Create account" : "Log in"}</button></p>
    </>}
    <NewConfirmSheet open={conflict !== null} onOpenChange={(o) => { if (!o && !busy) keep(); }} title={replaceTitle(conflict ?? [])} action="Replace it" cancelLabel="Keep my current plan" busy={busy} onConfirm={() => void store(true)} />
  </main></div>;
}
