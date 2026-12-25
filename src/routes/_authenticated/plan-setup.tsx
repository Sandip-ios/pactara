import { createFileRoute, Navigate, useNavigate } from "@tanstack/react-router";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { PlanSetupSignedIn } from "@/components/redesign/plan-setup/PlanSetupSignedIn";

export const Route = createFileRoute("/_authenticated/plan-setup")({
  head: () => ({
    meta: [
      { title: "Plan your workouts and meals · Pactara" },
      { name: "description", content: "Answer a few questions and get your workouts and meals for the week." },
      { property: "og:title", content: "Plan your workouts and meals · Pactara" },
      { property: "og:description", content: "Answer a few questions and get your workouts and meals for the week." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PlanSetupRoute,
});

/** New version only: starts at the first question and ends on Home. */
function PlanSetupRoute() {
  const version = useAppVersion();
  const { isLoading } = useAppPrefs();
  const navigate = useNavigate();
  if (isLoading) return null;
  if (version !== "new") return <Navigate to="/home" replace />;
  const home = () => navigate({ to: "/home", replace: true });
  return <div className="redesign-step3"><PlanSetupSignedIn entry="page" toFeed onSkip={() => void home()} onFinish={home} onExit={() => void home()} /></div>;
}
