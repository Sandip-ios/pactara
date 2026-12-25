import React, { type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Holds the launch prefetch and the new Home together: the launch may only warm
 * what the Home screen really reads, with the same keys, and anything the Home
 * screen starts reading must be either warmed at launch or listed here as
 * deliberately left for later. This is what went wrong before: the launch kept
 * warming the classic Home's data for members on the new Home.
 */
const used: { key: readonly unknown[]; enabled: boolean }[] = [];

vi.mock("@tanstack/react-query", async (original) => {
  const actual = await original<typeof import("@tanstack/react-query")>();
  const record = (o: { queryKey: readonly unknown[]; enabled?: unknown }) => void used.push({ key: o.queryKey, enabled: o.enabled !== false });
  return {
    ...actual,
    useQuery: ((o: Parameters<typeof actual.useQuery>[0]) => { record(o as never); return actual.useQuery(o); }) as typeof actual.useQuery,
    useInfiniteQuery: ((o: Parameters<typeof actual.useInfiniteQuery>[0]) => { record(o as never); return actual.useInfiniteQuery(o); }) as typeof actual.useInfiniteQuery,
  };
});
// Every server function answers "still loading": only which ones are asked for matters here.
vi.mock("@tanstack/react-start", async (original) => {
  const actual = await original<typeof import("@tanstack/react-start")>();
  const never = () => new Promise(() => undefined);
  const chain: Record<string, unknown> = {};
  for (const step of ["middleware", "inputValidator", "validator", "server", "client"]) chain[step] = () => chain;
  chain["handler"] = () => never;
  return { ...actual, createServerFn: () => chain, createMiddleware: () => chain, useServerFn: (fn: unknown) => fn };
});
vi.mock("@tanstack/react-router", async (original) => {
  const actual = await original<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
    useNavigate: () => () => undefined,
    useRouter: () => ({ preloadRoute: async () => undefined, subscribe: () => () => undefined, state: { location: { pathname: "/home" } } }),
    useRouterState: () => "/home",
    useRouteContext: () => ({ user: { id: "viewer" } }),
    useSearch: () => ({}),
    useParams: () => ({}),
  };
});
vi.mock("@/integrations/supabase/client", () => {
  const never = new Promise(() => undefined);
  const q: Record<string, unknown> = { then: (ok: never, bad: never) => never.then(ok, bad) };
  for (const step of ["select", "eq", "is", "in", "order", "limit", "range", "maybeSingle", "single", "gte", "lte", "neq", "update", "insert"]) q[step] = () => q;
  return {
    supabase: {
      from: () => q,
      rpc: () => q,
      auth: { getSession: () => never, getUser: () => never, onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => undefined } } }) },
      channel: () => ({ on: () => ({ subscribe: () => undefined }), subscribe: () => undefined }),
      removeChannel: () => undefined,
    },
  };
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NewHome } from "@/components/redesign/NewHome";
import { appPrefsQuery, mealFlagQuery } from "@/lib/app-prefs";
import { groupsTodayQuery, newHomeLaunchKeys, prefetchNewHome } from "@/lib/new-home-queries";
import { localDay } from "@/lib/local-day";

const today = localDay();
const keyOf = (k: readonly unknown[]) => JSON.stringify(k);

/** Read on Home, but on purpose not part of the launch: small, below the first screen, or only for some members. */
const LEFT_FOR_HOME = new Set(
  [
    ["personal-streak"], // only for a member with no crew
    ["home-suggestions"], // only when the feed is empty
    ["my-group-status"], // the notifications banner and one-time sheets, after the first screen
    ["push-permission"], // read from the phone, not the network
    ["feature-intros-seen", "viewer"], // one-time intro sheets, shown after the first screen settles
  ].map(keyOf),
);

function client() {
  return new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
}

function homeKeys(seed: (qc: QueryClient) => void) {
  used.length = 0;
  const qc = client();
  seed(qc);
  renderToStaticMarkup(<QueryClientProvider client={qc}><NewHome /></QueryClientProvider>);
  return [...new Set(used.filter((u) => u.enabled).map((u) => keyOf(u.key)))];
}

/** A new-version member with meal plans on, as the launch finds them once preferences and the flag are in. */
function newMember(qc: QueryClient) {
  qc.setQueryData(appPrefsQuery.queryKey, { app_version: "new", new_version_enabled: true } as never);
  qc.setQueryData(mealFlagQuery.queryKey, true);
  qc.setQueryData(groupsTodayQuery.queryKey, { groups: [], firstName: "Speed" } as never);
}

describe("launch prefetch for the new Home", () => {
  beforeEach(() => { used.length = 0; });

  it("warms exactly the keys it declares", () => {
    const qc = client();
    prefetchNewHome(qc, { today, meals: true });
    const warmed = qc.getQueryCache().getAll().map((q) => keyOf(q.queryKey)).sort();
    expect(warmed).toEqual(newHomeLaunchKeys({ today, meals: true }).map(keyOf).sort());
    expect(qc.getQueryCache().getAll().every((q) => q.state.fetchStatus === "fetching")).toBe(true);

    const noMeals = client();
    prefetchNewHome(noMeals, { today, meals: false });
    expect(noMeals.getQueryCache().getAll().map((q) => keyOf(q.queryKey))).not.toContain(keyOf(["meal-tile", today]));
  });

  it("warms nothing the Home screen does not read", () => {
    const read = new Set(homeKeys(newMember));
    for (const key of newHomeLaunchKeys({ today, meals: true })) expect(read, `Home no longer reads ${keyOf(key)}`).toContain(keyOf(key));
  });

  it("warms everything the Home screen reads for its first screen", () => {
    const warmed = new Set(newHomeLaunchKeys({ today, meals: true }).map(keyOf));
    const missing = homeKeys(newMember).filter((key) => !warmed.has(key) && !LEFT_FOR_HOME.has(key));
    expect(missing, "Home reads these but the launch does not warm them: add them to prefetchNewHome or to LEFT_FOR_HOME").toEqual([]);
  });

  it("Home finds the launch's answers instead of asking again", () => {
    const qc = client();
    newMember(qc);
    prefetchNewHome(qc, { today, meals: true });
    const before = qc.getQueryCache().getAll().length;
    used.length = 0;
    renderToStaticMarkup(<QueryClientProvider client={qc}><NewHome /></QueryClientProvider>);
    const extra = qc.getQueryCache().getAll().length - before;
    const expected = new Set(used.map((u) => keyOf(u.key)).filter((k) => !new Set(newHomeLaunchKeys({ today, meals: true }).map(keyOf)).has(k)));
    expect(extra).toBe(expected.size);
  });
});
