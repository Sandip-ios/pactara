import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { PlanSetupFlow } from "@/components/redesign/plan-setup/PlanSetupFlow";
import { PayoffScreen } from "@/components/redesign/plan-setup/PlanSetupResult";
import { PlanSetupSample } from "@/components/redesign/plan-setup/PlanSetupSample";
import { JoinCrewSignupScreen } from "@/components/redesign/signup/NewCrewSignupScreens";
import { PhotoScreen } from "@/components/redesign/signup/NewSignupScreens";
import { isNative } from "@/lib/native";
import { signupProgress, signupProgressPercent } from "@/lib/new-signup";
import { isPayoffDemoState, PAYOFF_DEMO_STATES, payoffDemo, type PayoffDemoState } from "@/lib/payoff-demo";
import { DEMO_CREWS, demoAnswers, demoSetupResult, parseDemoOptions, planSetupDemoAllowed } from "@/lib/plan-setup-demo";
import { localToday, payoffButton, type SetupSaveInput } from "@/lib/plan-setup-flow";
import { clearSetupSaved } from "@/lib/plan-setup-state";
import "@/components/redesign/first-open.css";
import "@/components/redesign/signup/new-signup.css";
import "@/components/redesign/plan-setup/plan-setup.css";

export const Route = createFileRoute("/plan-setup-demo")({
  // ?payoff=<state> opens the last screen on its own, in that state.
  validateSearch: (search: Record<string, unknown>): { payoff?: string } => (typeof search["payoff"] === "string" ? { payoff: search["payoff"] } : {}),
  head: () => ({ meta: [{ title: "Plan setup sample · Pactara" }, { name: "robots", content: "noindex, nofollow" }] }),
  component: PlanSetupDemo,
});

const ACCOUNT = "sample";
const AVATAR = "/plan-setup/demo-avatar.webp";

/** Preview-only sample: no account, nothing saved, made-up crews. Refused on the live site and in the phone app. */
function PlanSetupDemo() {
  const search = Route.useSearch();
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [stage, setStage] = useState<"photo" | "plan" | "crew" | "end">("photo");
  const [skipped, setSkipped] = useState(false);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [options, setOptions] = useState(() => parseDemoOptions(""));
  /** ?fail=1: every save in the first moments fails (also when dev tools run it twice), so the retry can be seen. */
  const failUntil = useRef(0);
  useEffect(() => {
    setAllowed(planSetupDemoAllowed(window.location.hostname, isNative()));
    setOptions(parseDemoOptions(window.location.search));
  }, []);
  const setup = useMemo(() => ({ teen: options.teen, mealsOn: true }), [options.teen]);
  if (allowed === null) return null;
  if (!allowed) return <Navigate to="/" replace />;
  if (isPayoffDemoState(search.payoff)) return <div className="redesign-step3"><PayoffSample state={search.payoff} /></div>;

  const band = options.teen ? "teen" as const : "adult" as const;
  const path = options.invited ? "invited" as const : "crew" as const;
  const progress = (step: "photo" | "method") => ({ ...signupProgress(step, band, path), percent: signupProgressPercent(step, band, path), label: "Signup progress" });
  const toPlan = () => {
    setRect(document.querySelector(".new-signup-photo, .new-signup-avatar")?.getBoundingClientRect() ?? null);
    setStage("plan");
  };
  const afterPlan = (skip: boolean) => { setSkipped(skip); setStage(options.invited ? "end" : "crew"); };
  const restart = () => { clearSetupSaved(ACCOUNT); failUntil.current = 0; setRect(null); setSkipped(false); setStage("photo"); };
  const save = async (input: SetupSaveInput) => {
    const fails = options.fail && Date.now() < (failUntil.current ||= Date.now() + 600);
    await new Promise((r) => setTimeout(r, 900));
    if (fails) throw new Error("Sample failure");
    return demoSetupResult(demoAnswers(input), setup, input.today, options.safe);
  };

  return <div className="redesign-step3 new-first-open-shell">
    {stage === "photo" ? <PhotoScreen progress={progress("photo")} preview={AVATAR} uploading={false} busy={false} onPickLibrary={() => undefined} onPickCamera={() => undefined} onSkip={toPlan} onDone={toPlan} /> : null}
    {stage === "plan" ? <PlanSetupFlow entry="signup" sample account={ACCOUNT} firstName="Alex" avatarUrl={AVATAR} options={setup} toFeed={options.invited} fromRect={rect} save={save} Payoff={PlanSetupSample} onSkip={() => afterPlan(true)} onFinish={() => afterPlan(false)} /> : null}
    {stage === "crew" ? <JoinCrewSignupScreen skippedPlan={skipped} progress={progress("method")} busy={false} crews={DEMO_CREWS} hasRequest={false} onRequest={() => setStage("end")} onRetry={() => undefined} onPick={() => setStage("end")} /> : null}
    {stage === "end" ? <><div className="ps-backdrop" aria-hidden="true" /><div className="ps-root"><div className="ps-screen">
      <div className="ps-body" style={{ justifyContent: "center" }}><h1 className="ps-h1">That's the end of the sample</h1><p className="ps-sub">Nothing was saved. {options.invited ? "An invited member would land on their feed here." : "In the app, the next screen depends on the crew choice."}</p></div>
      <div className="ps-foot"><button type="button" className="ps-primary" onClick={restart}>Start over</button></div>
    </div></div></> : null}
  </div>;
}

/** The last screen alone, in every state, with chips to switch. The button does nothing here. */
function PayoffSample({ state }: { state: PayoffDemoState }) {
  const [today] = useState(() => localToday());
  const demo = useMemo(() => payoffDemo(state, today), [state, today]);
  const chips = (
    <nav aria-label="Sample states" className="-mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {PAYOFF_DEMO_STATES.map((s) => (
        <Link key={s.key} to="/plan-setup-demo" search={{ payoff: s.key }} replace aria-current={s.key === state ? "page" : undefined}
          className="flex h-11 shrink-0 items-center rounded-full px-3.5 text-[14px] font-semibold"
          style={{ background: s.key === state ? "#1C1917" : "#F5F2EE", color: s.key === state ? "#FFFFFF" : "#1C1917" }}>{s.label}</Link>
      ))}
    </nav>
  );
  return <PayoffScreen key={state} top={chips} firstName={demo.firstName} line={demo.line} notes={demo.notes} days={demo.days} open={demo.open} button={payoffButton(state !== "rest")} busy={false} onNext={() => undefined} />;
}
