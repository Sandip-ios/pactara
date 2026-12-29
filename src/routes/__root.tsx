import type { ErrorComponentProps } from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import linkPreviewAsset from "@/assets/pactara-link-preview.jpg.asset.json";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { Toaster } from "@/components/ui/sonner";
import { SplashScreen } from "@/components/SplashScreen";
import { CHUNK_RELOAD_GUARD_MS, CHUNK_RETRY_DELAY_MS, chunkRecoveryStep, claimChunkRetry, hasRetriedChunk, isChunkLoadError, lastChunkReloadAt, noteStaleBuild, reloadKeepingPlace } from "@/lib/chunk-recovery";
import { ensureLaunchScreenGone, launchScreenUp, markLaunchRouteSettled } from "@/lib/launch-screen";
import { InAppNotifications } from "@/components/InAppNotifications";
import { NativeBootstrap } from "@/components/NativeBootstrap";
import { PostHogProvider } from "@/components/PostHogProvider";
import { clearDeviceCachesOnSignOut } from "@/lib/device-caches";
import { FIRST_FONTS_HREF, loadLaterFonts } from "@/lib/fonts";

function NotFoundComponent() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  const msg = (error as Error | undefined)?.message || "";
  const isChunkError = isChunkLoadError(msg);
  // Page code that failed to load (usually right after a publish): try the load
  // once more, then reload in place. Nothing else is shown unless both fail.
  const [recovering, setRecovering] = useState(isChunkError);

  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  useEffect(() => {
    if (!isChunkError || typeof window === "undefined") return;
    const here = window.location.pathname + window.location.search;
    const step = chunkRecoveryStep({ retried: hasRetriedChunk(here), lastReloadAt: lastChunkReloadAt(), now: Date.now() });
    if (step === "show") {
      setRecovering(false);
      return;
    }
    if (step === "reload") {
      reloadKeepingPlace();
      return;
    }
    claimChunkRetry(here);
    const timer = setTimeout(() => {
      void router.invalidate().finally(() => reset());
    }, CHUNK_RETRY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [isChunkError, router, reset, error]);

  if (isChunkError && recovering) {
    return (
      <div className="fixed inset-0 bg-white" aria-busy="true" data-testid="chunk-recovering">
        <div className="pt-new-top px-4" aria-hidden>
          <div className="mx-auto h-4 w-24 rounded-full bg-[#F4F2EF]" />
          <div className="mt-6 h-40 rounded-2xl bg-[#F4F2EF]" />
          <div className="mt-3 h-4 w-3/5 rounded-full bg-[#F4F2EF]" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (isChunkError) {
                reloadKeepingPlace();
                return;
              }
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>

          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" },
      { name: "theme-color", content: "#FFFFFF" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "Pactara" },
      { title: "Pactara: Stop guessing what to train and eat" },
      { name: "description", content: "Get workout and meal plans that fit you, and a crew to keep you going." },
      { name: "author", content: "Pactara" },
      { property: "og:title", content: "Pactara: Stop guessing what to train and eat" },
      { property: "og:description", content: "Get workout and meal plans that fit you, and a crew to keep you going." },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Pactara" },
      { property: "og:image", content: `https://pactara.lovable.app${linkPreviewAsset.url}` },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Pactara: Stop guessing what to train and eat" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Pactara: Stop guessing what to train and eat" },
      { name: "twitter:description", content: "Get workout and meal plans that fit you, and a crew to keep you going." },
      { name: "twitter:image", content: `https://pactara.lovable.app${linkPreviewAsset.url}` },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/png", sizes: "64x64", href: "/pactara-favicon-v2.png" },
      { rel: "apple-touch-icon", sizes: "180x180", href: "/pactara-apple-touch-v2.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: FIRST_FONTS_HREF,
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  // The launch screen covers pages the server can't draw (the entry and the
  // signed-in app); server-drawn public pages (invites, legal) show directly.
  // Decided once per page load, identically on server and client.
  const [showLaunch] = useState(() =>
    router.state.matches.some((m) => {
      const route = (router.routesById as unknown as Record<string, { options?: { ssr?: unknown } } | undefined>)[m.routeId];
      const ssr = route?.options?.ssr;
      return ssr === false;
    }),
  );
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        <SplashScreen show={showLaunch} />
        {children}
        <Scripts />
      </body>
    </html>
  );
}

/** Fades the launch screen once the router has settled on the first screen. */
function LaunchController() {
  const router = useRouter();
  // While the launch decides where to go, load the likeliest screens' code.
  useEffect(() => {
    if (!launchScreenUp()) return;
    for (const id of ["/_authenticated", "/_authenticated/home"]) {
      const route = (router.routesById as unknown as Record<string, unknown>)[id];
      if (route) void Promise.resolve(router.loadRouteChunk(route as never)).catch(() => undefined);
    }
  }, [router]);
  const settledAt = useRouterState({
    select: (s) => (s.status === "idle" && !s.isLoading ? s.location.pathname : null),
  });
  useEffect(() => {
    if (settledAt !== null) markLaunchRouteSettled(settledAt);
    ensureLaunchScreenGone();
  }, [settledAt]);
  useEffect(() => {
    window.addEventListener("pactara:launch-done", ensureLaunchScreenGone);
    return () => window.removeEventListener("pactara:launch-done", ensureLaunchScreenGone);
  }, []);
  return null;
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  // Tells the boot watchdog in SplashScreen's inline script that the app mounted.
  useEffect(() => {
    (window as unknown as { __pactaraMounted?: boolean }).__pactaraMounted = true;
  }, []);

  useEffect(() => clearDeviceCachesOnSignOut(), []);
  // Fonts used beyond the first screen: fetched once the app is up, not before the first paint.
  useEffect(() => loadLaterFonts(), []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    // Code that fails to load outside a navigation (a sheet, a native bridge):
    // reload in place, at most once per guard window.
    const maybeReload = (msg: string) => {
      if (!isChunkLoadError(msg)) return;
      const last = lastChunkReloadAt();
      if (last && Date.now() - last < CHUNK_RELOAD_GUARD_MS) return; // avoid reload loops
      reloadKeepingPlace();
    };
    const onError = (e: ErrorEvent) => maybeReload(e.message || "");
    const onRejection = (e: PromiseRejectionEvent) => {
      const reason = e.reason;
      const msg = typeof reason === "string" ? reason : reason?.message ?? "";
      maybeReload(msg);
    };
    // A failed preload (touching a link) only marks the app as out of date; the
    // navigation itself decides whether to retry or reload, so nobody is pulled
    // off the screen they are on.
    const onPreloadError = () => noteStaleBuild();
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    window.addEventListener("vite:preloadError", onPreloadError as EventListener);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
      window.removeEventListener("vite:preloadError", onPreloadError as EventListener);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <PostHogProvider>
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
        <Toaster />
        <LaunchController />
        <NativeBootstrap />
        <InAppNotifications />
      </PostHogProvider>
    </QueryClientProvider>

  );
}
