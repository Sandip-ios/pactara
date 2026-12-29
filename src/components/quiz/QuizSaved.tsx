import { useEffect, useRef, useState } from "react";
import { Mail } from "lucide-react";
import { photoUrl, photoX } from "@/lib/plan-setup-flow";
import { mealPhoto } from "@/lib/quiz/quiz-photos";
import type { SavedPage } from "@/lib/quiz/quiz-saved-page";
import { APP_STORE_URL } from "@/lib/quiz/saved-plan-copy";
import { QuizLogo } from "./QuizLogo";

/** How long the App Store gets to open before the page says what to do. */
const OPEN_MS = 2000;

export function QuizSaved({ page, onAppStore }: { page: SavedPage; onAppStore: () => void }) {
  const [stuck, setStuck] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const stop = () => { if (document.visibilityState === "hidden" && timer.current) clearTimeout(timer.current); };
    document.addEventListener("visibilitychange", stop);
    return () => { document.removeEventListener("visibilitychange", stop); if (timer.current) clearTimeout(timer.current); };
  }, []);
  const tap = () => {
    onAppStore();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (document.visibilityState === "visible") setStuck(true); }, OPEN_MS);
  };
  const { workout, meal } = page.cards;
  return <div className="qz-saved"><main className="qz-col">
    <div className="qz-top"><QuizLogo /></div>
    <div className="qz-saved-copy">
      <h1 tabIndex={-1}>Your plan is saved{page.name ? `, ${page.name}` : ""}</h1>
      {page.ageNote ? <p className="qz-saved-note">We picked a plan that fits your age instead.</p> : null}
      <p>Get the app and log in to start.</p>
    </div>
    <div className="qz-saved-cards">
      {workout ? <div className="qz-saved-card"><img src={photoUrl(workout.photo)} alt="" style={{ objectPosition: `${photoX(workout.photo)}% 50%` }} /><p><small>Day 1 workout</small><strong>{workout.name}</strong></p></div> : null}
      {meal ? <div className="qz-saved-card">{meal.photo ? <img src={mealPhoto(meal.photo)} alt="" /> : null}<p><small>Day 1 {meal.when}</small><strong>{meal.name}</strong></p></div> : null}
    </div>
    <div className="qz-saved-login"><Mail aria-hidden="true" /><p>Log in with<strong>{page.email}</strong></p></div>
    <div className="qz-saved-foot">
      <a className="qz-primary white" href={APP_STORE_URL} onClick={tap}>Get the app on the App Store</a>
      {page.newAccount ? <p>Your first 7 days are free. No card needed.</p> : null}
      <div role="status">{stuck ? <p className="qz-saved-stuck">Didn't open? Tap ••• at the top and choose Open in external browser, or search Pactara in the App Store.</p> : null}</div>
    </div>
  </main></div>;
}
