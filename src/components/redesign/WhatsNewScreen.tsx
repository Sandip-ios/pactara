import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { APP_PREFS_KEY } from "@/hooks/use-app-version";
import { FirstOpenProgress } from './FirstOpenProgress';
import type { FirstOpenStep } from '@/lib/first-open';

/** Full-screen intro shown the first time someone lands in the new version. */
export function WhatsNewScreen({ onClose, onContinue, steps }: { onClose?: () => void; onContinue?: () => void; steps?: FirstOpenStep[] }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async () => {
    setBusy(true);
    setError('');
    try {
    const { data: auth } = await supabase.auth.getUser();
    if (!auth.user) throw new Error('Please sign in again.');
    const { error: saveError } = await supabase.from("profiles").update({ new_version_seen_at: new Date().toISOString() }).eq("id", auth.user.id);
    if (saveError) throw saveError;
    await qc.invalidateQueries({ queryKey: APP_PREFS_KEY });
    setBusy(false);
    onClose?.();
    if (onContinue) onContinue();
    else navigate({ to: "/home" });
    } catch { setError('Could not continue. Please try again.'); setBusy(false); }
  };
  return (
    <div className={`redesign-step3 new-whats-new${steps ? ' with-progress' : ''}`}>
      {steps && <FirstOpenProgress step="whats-new" steps={steps} />}
      <div className="new-whats-new-content">
        <span className="new-whats-new-kicker">WHAT'S NEW</span>
        <h1>Pactara has a new look</h1>
        <p className="new-whats-new-intro">Your crews, streaks and check-ins didn't change. Here's what's new.</p>
        <ul className="new-whats-new-list">
          <Item emoji="⚡" tone="purple" title="Your next workout or meal in 10 seconds" line="Workout plans and meal plans to follow day by day. A quick quiz finds yours." />
          <Item emoji="📲" tone="green" title="Every workout and meal you've ever done, in your pocket" line="Build and log workouts and meals, and watch your lifts go up." />
          <Item emoji="🔥" tone="orange" title="Accountability through a crew" line="Check in with a quick video each day, and your crew sees it." />
        </ul>
        <div className="new-whats-new-footer">
          <Button variant="ghost" onClick={go} disabled={busy} className="new-whats-new-continue">Continue</Button>
          {error && <p role="alert">{error}</p>}
          <p>Prefer the old app? Switch back in <b>Settings</b>.</p>
        </div>
      </div>
    </div>
  );
}

function Item({ emoji, tone, title, line }: { emoji: string; tone: "purple" | "green" | "orange"; title: string; line: string }) {
  return (
    <li>
      <span aria-hidden="true" className={`new-whats-new-emoji ${tone}`}><span>{emoji}</span></span>
      <span className="new-whats-new-item-copy">
        <b>{title}</b>
        <span>{line}</span>
      </span>
    </li>
  );
}
