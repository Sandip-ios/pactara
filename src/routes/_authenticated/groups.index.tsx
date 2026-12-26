import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { lazy, Suspense } from "react";
import { useStatusBarScrollToTop } from "@/lib/status-bar-scroll";
import { PlanCompleteDialog } from "@/components/plans/PlanCompleteDialog";
import { usePlans } from "@/components/plans/PlanBits";
import { suggestNextPlan } from "@/lib/workout-plans";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { ExploreScreen } from "@/components/redesign/explore/ExploreScreen";
import { LIKE_KEY } from "@/lib/explore/like-key";
import { readFilterParam, type FilterKey } from "@/lib/plan-filters";

// Classic members only: kept out of what new-version members download for Discover.
const ClassicDiscoverPage = lazy(() =>
  import("@/components/plans/ClassicDiscoverPage").then((m) => ({ default: m.ClassicDiscoverPage })),
);

type DiscoverSearch = {
  mealplans?: number;
  invite?: string;
  /** Old links: plans, meals, workouts, foryou (new version, see tabFromLink) and crews (classic). */
  tab?: string;
  /** New version: More like this is open on this item, as its own step back. */
  like?: string;
  /** New version: search is open, as its own step back. */
  search?: number;
  complete?: string;
  /** "1": open scrolled to All plans (from the quiz's "Browse all plans with my answers"). */
  list?: string | number;
  /** New version: "1" = Discover › Plans filtered by the quiz answers; `dropped` = filters left off. */
  quiz?: number;
  dropped?: string;
  /** Comma lists; a single number stays a number so the URL reads ?days=3, not ?days=%223%22. */
} & Partial<Record<FilterKey, string | number>>;

/**
 * Classic Discover = workout plans only; the new version shows the wall (ExploreScreen). Crews live on Home ("Your crews"); old
 * /groups?tab=crews and /groups?invite=<id> links open Home with the crew
 * sheet (or that crew's invite) instead.
 */
export const Route = createFileRoute("/_authenticated/groups/")({
  // Filters live in the URL (comma lists) so coming back from a plan keeps them.
  validateSearch: (s: Record<string, unknown>): DiscoverSearch => ({
    ...(s['mealplans'] === 1 || s['mealplans'] === '1' ? { mealplans: 1 } : s['mealplans'] === 0 || s['mealplans'] === '0' ? { mealplans: 0 } : {}),
    invite: typeof s.invite === "string" && s.invite ? s.invite : undefined,
    tab: typeof s.tab === "string" && s.tab ? s.tab.slice(0, 20) : undefined,
    ...(typeof s["like"] === "string" && LIKE_KEY.test(s["like"]) ? { like: s["like"] } : {}),
    ...(s["search"] === 1 || s["search"] === "1" ? { search: 1 } : {}),
    complete: typeof s.complete === "string" && s.complete ? s.complete : undefined,
    list: readFilterParam(s.list),
    quiz: s.quiz === 1 || s.quiz === "1" ? 1 : undefined,
    dropped: typeof s.dropped === "string" && s.dropped ? s.dropped : undefined,
    days: readFilterParam(s.days),
    minutes: readFilterParam(s.minutes),
    equipment: readFilterParam(s.equipment),
    level: readFilterParam(s.level),
    goal: readFilterParam(s.goal),
  }),
  beforeLoad: ({ search }) => {
    if (search.invite)
      throw redirect({ href: `/home?invite=${encodeURIComponent(search.invite)}`, replace: true });
  },
  head: () => ({
    meta: [
      { title: "Discover · Pactara" },
      { name: "description", content: "Find workouts, plans and people on Pactara." },
      { property: "og:title", content: "Discover · Pactara" },
      { property: "og:description", content: "Find workouts, plans and people on Pactara." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DiscoverPage,
});

function DiscoverPage() {
  const version = useAppVersion();
  const prefs = useAppPrefs();
  if (prefs.isLoading) return null;
  return version === "new" ? (
    <NewDiscoverPage />
  ) : (
    <Suspense fallback={null}>
      <ClassicDiscoverPage />
    </Suspense>
  );
}

function NewDiscoverPage() {
  useStatusBarScrollToTop();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const { data: plans } = usePlans();
  const completed = plans?.find(plan => plan.slug === search.complete) ?? null;
  const nextSlug = completed ? suggestNextPlan(completed.slug) : null;
  const next = plans?.find(plan => plan.slug === nextSlug) ?? null;
  return <>
    <ExploreScreen like={search.like} searching={search.search === 1} urlTab={search.tab} />
    <PlanCompleteDialog completed={completed} next={next}
      onCloseComplete={() => void navigate({ from: "/groups/", to: "/groups", search: prev => ({ ...prev, complete: undefined }), replace: true })}
      openPlan={slug => void navigate({ to: "/plans/$slug", params: { slug } })} />
  </>;
}
