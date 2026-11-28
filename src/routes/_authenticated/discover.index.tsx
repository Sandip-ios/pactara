import { createFileRoute, Navigate } from '@tanstack/react-router';
export const Route = createFileRoute('/_authenticated/discover/')({
  head: () => ({ meta: [
    { title: 'Discover · Pactara' },
    { name: 'description', content: 'Discover workout plans, workouts and meals on Pactara.' },
    { property: 'og:title', content: 'Discover · Pactara' },
    { property: 'og:description', content: 'Discover workout plans, workouts and meals on Pactara.' },
    { property: 'og:type', content: 'website' }, { name: 'twitter:card', content: 'summary' },
  ] }), component: DiscoverRedirect,
});
function DiscoverRedirect() {
  const search = Route.useSearch();
  return <Navigate to="/groups" search={search} replace />;
}