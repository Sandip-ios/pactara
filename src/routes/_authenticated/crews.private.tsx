import { createFileRoute, Navigate } from '@tanstack/react-router';
import { NewCrewDiscoveryList } from '@/components/redesign/NewCrewDiscovery';
import { useAppPrefs, useAppVersion } from '@/hooks/use-app-version';

export const Route = createFileRoute('/_authenticated/crews/private')({
  head: () => ({ meta: [
    { title: "Private crews · Pactara" },
    { name: 'description', content: "Find private crews to train with on Pactara." },
    { property: 'og:title', content: "Private crews · Pactara" },
    { property: 'og:description', content: "Find private crews to train with on Pactara." },
    { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary' },
  ] }),
  component: CrewsListRoute,
});
function CrewsListRoute() {
  const prefs = useAppPrefs();
  const version = useAppVersion();
  if (!prefs.isSuccess) return null;
  return version === 'new' ? <NewCrewDiscoveryList kind="private" /> : <Navigate to="/groups" replace />;
}
