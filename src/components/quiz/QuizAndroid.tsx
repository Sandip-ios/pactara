import { useId, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Check, ChevronLeft } from "lucide-react";
import { cleanName } from "@/lib/quiz/quiz-flow";
import { joinAndroidWaitlist } from "@/lib/quiz/quiz.functions";
import { QuizLogo } from "./QuizLogo";

const looksLikeEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) && v.trim().length <= 254;

export function QuizAndroid({ name, email, source, done, onEmail, onSaved, onBack }: { name: string; email: string; source: string | null; done: boolean; onEmail: (v: string) => void; onSaved: () => void; onBack: () => void }) {
  const join = useServerFn(joinAndroidWaitlist);
  const id = useId();
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async () => {
    if (busy) return;
    if (!looksLikeEmail(email)) { setError("Enter a valid email address."); return; }
    setBusy(true);
    setError(null);
    try {
      const { status } = await join({ data: { email: email.trim(), ...(source ? { source } : {}), ...(website ? { website } : {}) } });
      if (status === "busy") setError("Too many people at once. Try again in a few minutes.");
      else onSaved();
    } catch { setError("That didn't go through. Try again."); }
    setBusy(false);
  };
  const who = cleanName(name);
  if (done) {
    return <div className="qz-light white"><main className="qz-col qz-plain">
      <div className="qz-plain-top"><QuizLogo /></div>
      <div className="qz-ok" aria-hidden="true"><Check /></div>
      <h1>You're on the list{who ? `, ${who}` : ""}</h1>
      <p className="qz-plain-sub">We'll email {email.trim()} when Pactara is on Android. Your first week is still here for you to use.</p>
      <button type="button" className="qz-primary" onClick={onBack}>Back to my week</button>
    </main></div>;
  }
  return <div className="qz-light white"><main className="qz-col qz-plain">
    <div className="qz-plain-top"><button type="button" className="qz-back" aria-label="Back" onClick={onBack}><ChevronLeft aria-hidden="true" /></button><QuizLogo /></div>
    <h1>Get Pactara on Android</h1>
    <p className="qz-plain-sub">We're only on iPhone right now. Leave your email and we'll tell you when Android is ready.</p>
    <form noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <label htmlFor={id}>Email</label>
      <input id={id} className="qz-field" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} enterKeyHint="send" value={email}
        aria-invalid={!!error} aria-describedby={error ? `${id}-error` : undefined} onChange={(e) => { onEmail(e.target.value); setError(null); }} />
      {/* People never see this field. */}
      <div className="qz-trap" aria-hidden="true"><input type="text" name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} /></div>
      {error ? <p id={`${id}-error`} className="qz-error" role="alert">{error}</p> : null}
      <button type="submit" className="qz-primary" disabled={busy}>{busy ? "Sending" : "Tell me when it's ready"}</button>
    </form>
    <p className="qz-small">We'll only email you about Pactara on Android.</p>
  </main></div>;
}
