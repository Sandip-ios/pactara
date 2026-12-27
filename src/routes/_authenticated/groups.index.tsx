import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useStatusBarScrollToTop } from "@/lib/status-bar-scroll";
import { PlanCompleteDialog } from "@/components/plans/PlanCompleteDialog";
import { usePlans } from "@/components/plans/PlanBits";
import { suggestNextPlan } from "@/lib/workout-plans";
import { PlansDiscover } from "@/components/plans/PlansDiscover";
import { useAppPrefs, useAppVersion } from "@/hooks/use-app-version";
import { ExploreScreen } from "@/components/redesign/explore/ExploreScreen";
import { LIKE_KEY } from "@/lib/explore/like-key";
import { DISCOVER_INTRO } from "@/lib/feature-intro";
import { useMarkFeatureIntroSeenOnce } from "@/components/redesign/intro/FeatureIntro";
import {
  FILTER_KEYS,
  cleanFilter,
  readFilterParam,
  toFilterParam,
  type FilterKey,
  type PlanFilters,
} from "@/lib/plan-filters";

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

const D_INK = "#141218";
const DISCOVER_TOP = "max(56px, calc(env(safe-area-inset-top) + 12px))";

function DiscoverPage() {
  const version = useAppVersion();
  const prefs = useAppPrefs();
  if (prefs.isLoading) return null;
  return version === "new" ? <NewDiscoverPage /> : <ClassicDiscoverPage />;
}

function NewDiscoverPage() {
  useStatusBarScrollToTop();
  // Finding the new Discover on your own means its intro sheet never needs to show.
  const markIntroSeen = useMarkFeatureIntroSeenOnce();
  useEffect(() => {
    markIntroSeen(DISCOVER_INTRO);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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

function ClassicDiscoverPage() {
  useStatusBarScrollToTop();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const completeSlug = search.complete;
  useEffect(() => {
    if (search.tab === "crews") void navigate({ to: "/home", search: { crews: 1 }, replace: true });
  }, [search.tab, navigate]);
  const [query, setQuery] = useState("");
  const filters = useMemo(() => {
    const f = {} as PlanFilters;
    for (const k of FILTER_KEYS) f[k] = cleanFilter(k, String(search[k] ?? "").split(","));
    return f;
  }, [search]);
  const setFilters = (f: PlanFilters) =>
    navigate({
      from: "/groups/",
      to: "/groups",
      search: (prev) => {
        const next = { ...prev };
        for (const k of FILTER_KEYS) next[k] = toFilterParam(f[k]);
        return next;
      },
      replace: true,
      resetScroll: false,
    });

  return (
    <div
      data-scroll-root
      className="fixed inset-0 w-full overflow-y-auto overscroll-none"
      style={{ background: "#F4F2EF", fontFamily: "Inter, system-ui, sans-serif", color: D_INK }}
    >
      <div
        className="flex flex-col gap-[18px] px-4 pb-[130px]"
        style={{ paddingTop: DISCOVER_TOP }}
      >
        <h1 className="mx-1 text-[30px] font-extrabold tracking-[-0.6px]" style={{ color: D_INK }}>
          Discover
        </h1>
        <label
          className="flex h-[50px] items-center gap-[10px] rounded-[25px] bg-white px-[14px]"
          style={{ border: "1.5px solid #E7E3DE" }}
        >
          <Search size={20} className="shrink-0" style={{ color: "#78716C" }} aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={'Try "no equipment" or "glutes"'}
            aria-label="Search plans"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-[#A8A29E]"
            style={{ color: D_INK }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="-mr-2 flex h-11 w-11 shrink-0 items-center justify-center"
            >
              <X size={16} style={{ color: "#78716C" }} />
            </button>
          )}
        </label>
        <PlansDiscover
          query={query}
          onClearQuery={() => setQuery("")}
          filters={filters}
          onFiltersChange={setFilters}
          completeSlug={completeSlug}
          scrollToList={!!search.list}
          onScrolledToList={() =>
            navigate({
              from: "/groups/",
              to: "/groups",
              search: (prev) => ({ ...prev, list: undefined }),
              replace: true,
              resetScroll: false,
            })
          }
          onCloseComplete={() =>
            navigate({
              from: "/groups/",
              to: "/groups",
              search: (prev) => ({ ...prev, complete: undefined }),
              replace: true,
            })
          }
        />
      </div>
    </div>
  );
}
