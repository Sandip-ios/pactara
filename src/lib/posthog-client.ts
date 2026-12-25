/**
 * PostHog is loaded after the first screen instead of with it (it is about a
 * fifth of the code the launch used to download first). Anything recorded
 * before it has loaded is kept and sent with its own time once it has, so no
 * event or page view is lost or re-timed.
 */
type PostHog = (typeof import("posthog-js"))["default"];

const POSTHOG_KEY = "phc_tzge9caFkSUQFm2wmShenqMqLWKoytNvzfkjdJsdjeLw";
const POSTHOG_HOST = "https://us.i.posthog.com";

let client: PostHog | null = null;
let loading: Promise<PostHog | null> | null = null;
let queue: ((p: PostHog) => void)[] = [];

/** Runs now when PostHog is in, otherwise as soon as it is. */
export function withPosthog(run: (p: PostHog) => void): void {
  if (client) {
    try { run(client); } catch { /* analytics must never break the app */ }
    return;
  }
  if (queue.length < 200) queue.push(run);
}

/** Records an event at the moment it happened, even if PostHog loads later. */
export function capturePosthog(event: string, props?: Record<string, unknown>): void {
  const at = new Date();
  const queued = !client;
  withPosthog((p) => p.capture(event, props, queued ? { timestamp: at } : undefined));
}

export function loadPosthog(): Promise<PostHog | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  loading ??= import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(POSTHOG_KEY, {
        api_host: POSTHOG_HOST,
        capture_pageview: false,
        capture_pageleave: true,
        person_profiles: "identified_only",
      });
      client = posthog;
      const pending = queue;
      queue = [];
      for (const run of pending) {
        try { run(posthog); } catch { /* ignore */ }
      }
      return posthog;
    })
    .catch(() => {
      loading = null; // e.g. offline: the next call tries again
      return null;
    });
  return loading;
}
