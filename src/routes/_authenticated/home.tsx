import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { launchScreenUp, useLaunchHold } from "@/lib/launch-screen";
import { loadClassicHome, loadNewHome } from "@/lib/home-chunks";

// Each version's Home is its own download (the launch starts the right one
// early, see launch-start.ts), so nobody loads the Home they never see.
const NewHome = lazy(() => loadNewHome().then((m) => ({ default: m.NewHome })));
const ClassicHome = lazy(() => loadClassicHome().then((m) => ({ default: m.ClassicHomePage })));

export const Route = createFileRoute("/_authenticated/home")({
  component: HomePage,
  head: () => ({
    meta: [
      { title: "Home · Pactara" },
      { name: "description", content: "Your daily check-ins, streaks, and accountability crew on Pactara." },
      { property: "og:title", content: "Home · Pactara" },
      { property: "og:description", content: "Your daily check-ins, streaks, and accountability crew on Pactara." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
});

/** Keeps the launch screen up while Home's code or the member's version is still arriving. */
function HoldLaunch() {
  useLaunchHold(true);
  return null;
}

function HomePage() {
  const version = useAppVersion();
  const prefs = useAppPrefs();
  // Behind the launch screen, wait for the member's version instead of drawing
  // the classic Home first and swapping. Once the launch screen is gone (its
  // cap passed, offline, or a later visit) this behaves as before: classic
  // until the version is known.
  const [launching, setLaunching] = useState(launchScreenUp);
  useEffect(() => {
    if (!launching) return;
    const done = () => setLaunching(false);
    if (!launchScreenUp()) return done();
    window.addEventListener("pactara:launch-done", done);
    return () => window.removeEventListener("pactara:launch-done", done);
  }, [launching]);
  if (launching && prefs.isPending && prefs.fetchStatus === "fetching") return <HoldLaunch />;
  return <Suspense fallback={<HoldLaunch />}>{version === "new" ? <NewHome /> : <ClassicHome />}</Suspense>;
}
