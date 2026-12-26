import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { useStatusBarScrollToTop } from "@/lib/status-bar-scroll";
import { PlansDiscover } from "@/components/plans/PlansDiscover";
import {
  FILTER_KEYS,
  cleanFilter,
  toFilterParam,
  type PlanFilters,
} from "@/lib/plan-filters";

const Route = getRouteApi("/_authenticated/groups/");
const D_INK = "#141218";
const DISCOVER_TOP = "max(56px, calc(env(safe-area-inset-top) + 12px))";

/** Classic Discover (workout plans), unchanged. Its own file so new-version members never download it. */
export function ClassicDiscoverPage() {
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
