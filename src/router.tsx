import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { loadChunkWithRetry, noteStaleBuild } from "./lib/chunk-recovery";

/**
 * A screen's code that fails to load is tried once more before the router's
 * own "reload the page" kicks in. The router clears a component's `preload`
 * once its code is in, which is how a finished load is told from a failed one.
 */
function retryScreenCode(routesById: Record<string, unknown>) {
  for (const route of Object.values(routesById)) {
    const comp = (route as { options?: { component?: { preload?: () => Promise<unknown> | undefined } } }).options?.component;
    const original = comp?.preload;
    if (!comp || !original) continue;
    const wrapped = () =>
      loadChunkWithRetry({
        load: () => (comp.preload === wrapped ? original() : undefined),
        loaded: () => comp.preload !== wrapped,
        wait: (ms) => new Promise((r) => setTimeout(r, ms)),
        onStale: noteStaleBuild,
      });
    comp.preload = wrapped;
  }
}

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        // Show cached data instantly when returning to a screen, refresh behind it.
        staleTime: 30_000,
        gcTime: 5 * 60_000,
      },
    },
  });

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    // Load the route's code as soon as the user touches a link/tab.
    defaultPreload: "intent",
    defaultPreloadDelay: 0,
    defaultPreloadStaleTime: 30_000,
  });

  // Remember the previous in-app screen so "back" can avoid auth pages.
  if (typeof window !== "undefined") {
    retryScreenCode(router.routesById as unknown as Record<string, unknown>);
    router.subscribe("onResolved", ({ fromLocation, toLocation }) => {
      if (fromLocation && fromLocation.pathname !== toLocation.pathname) {
        sessionStorage.setItem("pactara:prev-path", fromLocation.pathname);
      }
    });
  }

  return router;
};
