import { TooYoungScreen } from "@/components/redesign/signup/NewSignupScreens";
import "@/components/redesign/first-open.css";
import "@/components/redesign/signup/new-signup.css";

/** The normal sign-up's own screen. */
export function QuizTooYoung({ onBack }: { onBack: () => void }) {
  return <div className="redesign-step3 new-first-open-shell"><TooYoungScreen onBack={onBack} /></div>;
}
