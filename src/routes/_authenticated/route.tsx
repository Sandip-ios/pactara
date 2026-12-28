import { createFileRoute, Outlet, redirect, useNavigate, useRouterState } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { BottomTabs } from "@/components/BottomTabs";
import { NewBottomTabs } from "@/components/redesign/NewBottomTabs";
import { PendingTabScreen } from "@/components/redesign/PendingTabScreen";
import { ImportSheetOnRequest } from "@/components/redesign/import/ImportSheet";
import { FirstOpenFlow } from "@/components/redesign/FirstOpenFlow";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { WorkoutBar } from "@/components/workout/WorkoutBar";
import { TimezoneSync } from "@/components/TimezoneSync";
import { rememberLaunchHint } from "@/lib/launch-hint";
import { primeExerciseLibrary } from "@/lib/exercise-library-device";
import { loadClassicHome, loadNewHome } from "@/lib/home-chunks";
import { getTrialEligibility } from "@/lib/revenuecat";
import { areBottomTabsHidden, subscribeBottomTabsHidden } from "@/hooks/use-hide-bottom-tabs";
import { getPendingPact } from "@/lib/pact.functions";
import { getPendingGoal } from "@/lib/member-goal.functions";
import { wasApprovedIntoCrew } from "@/lib/crew-join.functions";
import { parseVersionParam, previewOverrideAllowed, resolveAppVersion } from "@/lib/app-version";
import { hasActiveMembership } from "@/lib/membership";
import { didStartupChecksRun, useLaunchHold } from "@/lib/launch-screen";
import { setLayoutOverlayState } from "@/lib/app-overlays";
import { showsBottomNav } from "@/lib/bottom-nav-visibility";
import { trialOver, trialStart } from "@/lib/trial";
import { useQuizFirstOpen } from "@/hooks/use-quiz-first-open";
import { useApplyPendingFollow } from "@/hooks/use-apply-pending-follow";

// The paywalls only show once the trial check has answered, so their code loads then, not at launch.
const TrialEndedPaywall = lazy(() => import("@/components/TrialEndedPaywall").then((m) => ({ default: m.TrialEndedPaywall })));
const NewTrialEndedPaywall = lazy(() => import("@/components/redesign/NewTrialEndedPaywall").then((m) => ({ default: m.NewTrialEndedPaywall })));
const NewTrialOffer = lazy(() => import("@/components/redesign/NewTrialOffer").then((m) => ({ default: m.NewTrialOffer })));

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ context }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/login" });
    // The exercise catalog this device kept for this account (no-op once it is in memory).
    primeExerciseLibrary(context.queryClient, data.session.user.id);
    return { user: data.session.user };
  },
  component: AuthLayout,
});

// Once the start-up check has resolved in this session it re-runs silently on
// later navigations. On a cold launch the entry screen already ran it (in
// parallel, behind the launch screen), so the first run here is skipped.
let pactCheckResolved = false;
// Checked once per app launch so users can still leave the match screen.
// The launch's own run of the checks stands in for the first run here.
let launchChecksConsumed = false;

function AuthLayout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const onGoalRoute = pathname.startsWith("/goal/");
  const onPactRoute = pathname.startsWith("/pact/") || onGoalRoute;
  const [pactChecked, setPactChecked] = useState(() => pactCheckResolved || didStartupChecksRun());
  // Opened straight onto an app screen (not via the entry): keep the launch
  // screen up until this check says where to go, so nothing flashes first.
  useLaunchHold(!onPactRoute && !pactChecked);

  // Everyone sets a personal goal, then signs the group pact, before the app.
  useEffect(() => {
    if (onPactRoute) return;
    if (didStartupChecksRun() && !launchChecksConsumed) {
      launchChecksConsumed = true;
      pactCheckResolved = true;
      setPactChecked(true);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [goalRes, res] = await Promise.all([
          getPendingGoal().catch(() => null),
          getPendingPact().catch(() => null),
        ]);
        if (cancelled) return;
        if (goalRes?.groupId) {
          // The preview-only ?v= switch is applied by the router after the first
          // render, so read it straight off the address here as well.
          const override = previewOverrideAllowed(window.location.hostname) ? parseVersionParam(window.location.search) : null;
          const effective = override ?? appVersion;
          // A member approved through a join request answers the new version's
          // own goal sheet instead of being sent to the classic goal screen.
          const approvedIn = effective === "new"
            ? await wasApprovedIntoCrew({ data: { groupId: goalRes.groupId } }).then((r) => r.approved).catch(() => false)
            : false;
          if (!approvedIn) {
            navigate({ to: "/goal/$groupId", params: { groupId: goalRes.groupId }, replace: true });
            return;
          }
        }
        if (res?.groupId) {
          navigate({ to: "/pact/$groupId", params: { groupId: res.groupId }, replace: true });
          return;
        }
      } catch {
        /* ignore — never block the app on this check */
      }
      if (cancelled) return;
      pactCheckResolved = true;
      setPactChecked(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [pathname, onPactRoute, navigate]);

  // New members see the intro offer once, after the pact / partner screens.
  const [introPaywall, setIntroPaywall] = useState(false);

  const tabsHiddenByModal = useSyncExternalStore(
    subscribeBottomTabsHidden,
    areBottomTabsHidden,
    () => false,
  );
  const appVersion = useAppVersion();
  const appPrefs = useAppPrefs();
  // Remembered on the device only to start the right Home's data early at the next launch.
  const prefsData = appPrefs.data;
  useEffect(() => {
    if (!appPrefs.isSuccess) return;
    const version = resolveAppVersion(prefsData?.new_version_enabled, prefsData?.app_version);
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) rememberLaunchHint(data.session.user.id, { version });
    });
    // Home's code for this version, ready before the Home tab is tapped.
    void (version === "new" ? loadNewHome() : loadClassicHome()).catch(() => undefined);
  }, [appPrefs.isSuccess, prefsData?.new_version_enabled, prefsData?.app_version]);
  // A plan saved on the public quiz starts the first time they are here.
  const quizOpen = useQuizFirstOpen();
  // A "Join free to follow" profile link, applied once after signup or login.
  useApplyPendingFollow(pactChecked && !onPactRoute);
  // New version: the nav shows only on the four tab roots (allow-list); every
  // other screen relies on its back button. Classic keeps its hide list.
  const hideTabs =
    tabsHiddenByModal ||
    (appVersion === "new"
      ? !showsBottomNav(pathname)
      : pathname.startsWith("/check-in/") ||
        pathname.startsWith("/pact/") ||
        pathname.startsWith("/goal/") ||
        pathname === "/partner" ||
        pathname === "/new-pactara" ||
        pathname === "/find-plan" ||
        pathname === "/match" ||
        pathname.startsWith("/plans/") ||
        pathname === "/workout" ||
        pathname.startsWith("/workout/") ||
        pathname.startsWith("/exercises/") ||
        pathname.startsWith("/chat"));

  const [trialState, setTrialState] = useState<{
    expired: boolean;
    subscribed: boolean;
    firstName: string | null;
    daysActive: number;
    loading: boolean;
  } | null>({ expired: false, subscribed: false, firstName: null, daysActive: 0, loading: true });

  // Show the one-time intro paywall (queued by signup) once we're inside the
  // app — but never to someone who already has an active membership.
  useEffect(() => {
    if (onPactRoute || pathname === "/partner" || !pactChecked) return;
    if (trialState === null || trialState.loading) return; // wait for the subscription check
    if (trialState.subscribed) {
      try { localStorage.removeItem("show-intro-paywall"); } catch { /* ignore */ }
      return;
    }
    if (typeof localStorage === "undefined" || localStorage.getItem("show-intro-paywall") !== "1") return;
    // Wait until we know which version this member uses, so the right offer shows.
    if (!appPrefs.isFetched) return;
    if (appVersion !== "new") {
      setIntroPaywall(true);
      return;
    }
    // New version: skip the free-week offer for people Apple says can't get a trial.
    let cancelled = false;
    getTrialEligibility().then((eligibility) => {
      if (cancelled) return;
      if (eligibility === "ineligible") {
        try { localStorage.removeItem("show-intro-paywall"); } catch { /* ignore */ }
        return;
      }
      setIntroPaywall(true);
    });
    return () => {
      cancelled = true;
    };
  }, [pathname, onPactRoute, pactChecked, trialState, appVersion, appPrefs.isFetched]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: auth } = await supabase.auth.getUser();
      const userId = auth.user?.id;
      if (!userId) {
        if (!cancelled) setTrialState({ expired: false, subscribed: false, firstName: null, daysActive: 0, loading: false });
        return;
      }
      const [{ data: profile }, { data: quiz }] = await Promise.all([
        supabase.from("profiles").select("created_at, name").eq("id", userId).maybeSingle(),
        supabase.from("quiz_signups").select("app_opened_at").eq("user_id", userId).maybeSingle(),
      ]);
      if (cancelled) return;

      const dateCandidates = [auth.user?.created_at, profile?.created_at]
        .map((date) => (date ? new Date(date).getTime() : Number.NaN))
        .filter((time) => Number.isFinite(time) && time > 0);
      const created = dateCandidates.length ? Math.min(...dateCandidates) : Date.now();
      const now = Date.now();
      const daysActive = Math.max(0, Math.floor((now - created) / 86400000));

      const subscribed = await hasActiveMembership(userId);


      // Debug override: append ?paywall=1 to any URL, or set localStorage.pactara-force-paywall=1
      const forced =
        (typeof window !== "undefined" &&
          new URLSearchParams(window.location.search).get("paywall") === "1") ||
        (typeof localStorage !== "undefined" &&
          localStorage.getItem("pactara-force-paywall") === "1");
      const expired = forced || (!subscribed && trialOver(trialStart(created, quiz, now), now));

      const firstName = (profile?.name || auth.user?.user_metadata?.name || "").split(" ")[0] || null;
      setTrialState({ expired, subscribed, firstName, daysActive, loading: false });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Lets Home hold one-time sheets while a paywall is up or still being decided.
  useEffect(() => {
    setLayoutOverlayState({
      pending: !trialState || trialState.loading,
      blocking: introPaywall || Boolean(trialState?.expired),
    });
  }, [trialState, introPaywall]);

  return (
    <>
      <TimezoneSync />
      <Outlet />
      {/* A tapped tab shows its loading state at once instead of the old screen. */}
      {appVersion === "new" && <PendingTabScreen />}
      {/* No nav until the version is known: a reload must never flash the classic bar at a new-version member. */}
      {!hideTabs && appPrefs.isFetched && (appVersion === "new" ? <NewBottomTabs /> : <BottomTabs />)}
      {appVersion === "new" && appPrefs.isSuccess && <FirstOpenFlow quiz={quizOpen} />}
      {appVersion === "new" && <ImportSheetOnRequest />}
      <WorkoutBar tabsVisible={!hideTabs} />
      <Suspense fallback={null}>
      {introPaywall && !(trialState?.expired) && appVersion === "new" && (
        <NewTrialOffer
          onDismiss={() => {
            localStorage.removeItem("show-intro-paywall");
            setIntroPaywall(false);
          }}
        />
      )}
      {introPaywall && !(trialState?.expired) && appVersion !== "new" && (
        <TrialEndedPaywall
          firstName={trialState?.firstName ?? null}
          mode="intro"
          onDismiss={() => {
            localStorage.removeItem("show-intro-paywall");
            setIntroPaywall(false);
          }}
        />
      )}
      {trialState && !trialState.loading && trialState.expired && (
        appVersion === "new" ? (
          <NewTrialEndedPaywall firstName={trialState.firstName} />
        ) : (
          <TrialEndedPaywall firstName={trialState.firstName} daysActive={trialState.daysActive} />
        )
      )}
      </Suspense>
    </>
  );
}
