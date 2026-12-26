import { Suspense } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProfileView } from "@/components/profile/ProfileView";
import { NewOwnProfile } from '@/components/redesign/NewOwnProfile';
import { useAppVersion } from '@/hooks/use-app-version';
import { isNewProfileVisit, ownNewProfileOptions } from '@/components/redesign/profile-query';
import { parseProfileTab, type ProfileTab } from '@/components/redesign/NewProfileParts';
import { OwnProfileSkeleton } from '@/components/redesign/ProfileShell';

export const Route = createFileRoute("/_authenticated/profile")({
  validateSearch: (search: Record<string, unknown>): { tab?: ProfileTab } => { const tab = parseProfileTab(search['tab']); return tab ? { tab } : {}; },
  // Starts the profile's data without holding the screen back: the tab opens on its loading state at once.
  loader: ({ context }) => { void isNewProfileVisit(context.queryClient).then((isNew) => (isNew ? context.queryClient.prefetchQuery(ownNewProfileOptions) : undefined)).catch(() => undefined); },
  head: () => ({ meta: [{ title: 'Your profile · Pactara' }, { name: 'description', content: 'Your Pactara check-ins, crew goals and weekly progress.' }, { property: 'og:title', content: 'Your profile · Pactara' }, { property: 'og:description', content: 'Your Pactara check-ins, crew goals and weekly progress.' }, { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const version = useAppVersion();
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return version === 'new' ? <Suspense fallback={<OwnProfileSkeleton />}><NewOwnProfile tab={tab ?? 'checkins'} onTab={t => void navigate({ search: t === 'checkins' ? {} : { tab: t }, replace: true })} /></Suspense> : <ProfileView />;
}
