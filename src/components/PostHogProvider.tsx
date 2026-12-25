import { useEffect, type ReactNode } from "react";
import { useRouter } from "@tanstack/react-router";
import { capturePosthog, loadPosthog, withPosthog } from "@/lib/posthog-client";
import { launchScreenUp } from "@/lib/launch-screen";
import { supabase } from "@/integrations/supabase/client";
import { recordAppOpen } from "@/lib/admin/analytics.functions";
import { isNative } from "@/lib/native";


let initialized = false;

export function PostHogProvider({ children }: { children: ReactNode }) {
  const router = useRouter();

  useEffect(() => {
    if (typeof window === "undefined" || initialized) return;
    initialized = true;
    capturePosthog("$pageview", { $current_url: window.location.href });

    void supabase.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      if (user) withPosthog((p) => p.identify(user.id, { email: user.email }));
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session?.user) {
        const user = session.user;
        withPosthog((p) => p.identify(user.id, { email: user.email }));
      } else if (event === "SIGNED_OUT") {
        withPosthog((p) => p.reset());
      }
    });

    // PostHog's own code loads once the first screen is up, so it never
    // competes with the app's code and data on a slow connection.
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      window.removeEventListener("pactara:launch-done", start);
      const idle = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
      if (idle) idle(() => void loadPosthog(), { timeout: 4000 });
      else window.setTimeout(() => void loadPosthog(), 1500);
    };
    if (launchScreenUp()) {
      window.addEventListener("pactara:launch-done", start);
      // Never later than this, whatever the launch does.
      window.setTimeout(start, 12_000);
    } else start();
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener("pactara:launch-done", start);
    };
  }, []);


  // Records app opens for the founder dashboard. One open per 30 minutes of
  // foreground activity, so a quick tab switch doesn't inflate the number.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const KEY = "last-app-open-recorded";
    const platform = isNative() ? "native" : "web";

    const track = async () => {
      const last = Number(localStorage.getItem(KEY) || 0);
      if (Date.now() - last < 30 * 60 * 1000) return;
      const { data } = await supabase.auth.getSession();
      if (!data.session) return;
      localStorage.setItem(KEY, String(Date.now()));
      try {
        await recordAppOpen({ data: { platform } });
      } catch {
        // analytics must never break the app
      }
    };

    void track();
    const onVisible = () => {
      if (document.visibilityState === "visible") void track();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  useEffect(() => {
    const unsub = router.subscribe("onResolved", () => {
      if (initialized) capturePosthog("$pageview", { $current_url: window.location.href });
    });
    return () => unsub();
  }, [router]);



  return <>{children}</>;
}
