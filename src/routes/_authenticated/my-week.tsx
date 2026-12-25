import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { MyWeekPage } from "@/components/redesign/home/MyWeekPage";

export const Route = createFileRoute("/_authenticated/my-week")({
  head: () => ({
    meta: [
      { title: "My week · Pactara" },
      { name: "description", content: "Your workouts and meals for the week." },
      { property: "og:title", content: "My week · Pactara" },
      { property: "og:description", content: "Your workouts and meals for the week." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: MyWeekRoute,
});

/** New version only. */
function MyWeekRoute() {
  const version = useAppVersion();
  const { isLoading } = useAppPrefs();
  if (isLoading) return null;
  if (version !== "new") return <Navigate to="/home" replace />;
  return <div className="redesign-step3"><MyWeekPage /></div>;
}
