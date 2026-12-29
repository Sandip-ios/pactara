/**
 * Where a cold launch lands. Pure: the facts are gathered while the launch
 * screen is up (see launch-start.ts) and this picks the first screen, so the
 * member goes straight there with no flash of Home first.
 *
 * Priority:
 *  1. an invite link (existing behaviour, signed in or not)
 *  2. signed out → in the app, /login when this device has logged in before,
 *     otherwise /signup (the welcome page); the web keeps its landing page;
 *     a shared workout, plan, meal or import link (/w/…, /p/…, /meal/…, /i/…) works signed out
 *  3. a notification tap or deep link (including those shared links) → that screen
 *  4. signup left part-way → resume it
 *  5. unfinished goal → /goal, unsigned pact → /pact
 *     (partner matching is retired, so no launch goes to /partner)
 *  6. otherwise Home
 */
export type LaunchFacts = {
  native: boolean;
  signedIn: boolean;
  /** Someone has logged in or signed up on this device before (see last-email.ts). */
  loggedInBefore: boolean;
  inviteGroupId: string | null;
  linkPath: string | null;
  signupResume: { groupId: string | null } | null;
  goalGroupId: string | null;
  pactGroupId: string | null;
};

export type LaunchDestination =
  | { to: "join"; groupId: string }
  | { to: "login" }
  | { to: "landing" }
  | { to: "link"; href: string }
  | { to: "signup" }
  | { to: "goal"; groupId: string }
  | { to: "pact"; groupId: string }
  | { to: "home" };

/** Links that open a page signed in or out (a shared workout, plan, meal or import). */
export function isPublicLinkPath(path: string | null | undefined): boolean {
  if (!path) return false;
  return /^\/w\/[A-Za-z0-9]{8}\/?(\?|#|$)/.test(path) || /^\/p\/[a-z0-9]+(?:-[a-z0-9]+)*\/?(\?|#|$)/.test(path)
    || /^\/meal\/[A-Za-z0-9]{8}\/?(\?|#|$)/.test(path) || /^\/i\/[A-Za-z0-9_-]{5,40}\/?(\?|#|$)/.test(path);
}

export function decideLaunch(f: LaunchFacts): LaunchDestination {
  if (f.inviteGroupId) return { to: "join", groupId: f.inviteGroupId };
  if (!f.signedIn) {
    if (isPublicLinkPath(f.linkPath)) return { to: "link", href: f.linkPath! };
    if (!f.native) return { to: "landing" };
    return f.loggedInBefore ? { to: "login" } : { to: "signup" };
  }
  if (f.linkPath) return { to: "link", href: f.linkPath };
  if (f.signupResume) return { to: "signup" };
  if (f.goalGroupId) return { to: "goal", groupId: f.goalGroupId };
  if (f.pactGroupId) return { to: "pact", groupId: f.pactGroupId };
  return { to: "home" };
}

const APP_HOSTS = new Set(["pactara.lovable.app", "pactara.app", "www.pactara.app", "localhost", "localhost:8080"]);

/**
 * In-app path for a notification URL or deep link: "/home?post=…" stays as is,
 * "https://pactara.lovable.app/plans/x" → "/plans/x", "pactara://chat/abc" →
 * "/chat/abc". Other sites, and the bare root (nothing to open), give null.
 */
export function toAppPath(value: string | null | undefined): string | null {
  if (!value) return null;
  const raw = value.trim();
  if (!raw) return null;
  let path: string;
  if (raw.startsWith("/") && !raw.startsWith("//")) {
    path = raw;
  } else {
    let url: URL;
    try {
      url = new URL(raw);
    } catch {
      return null;
    }
    if (url.protocol === "http:" || url.protocol === "https:") {
      if (!APP_HOSTS.has(url.host)) return null;
      path = `${url.pathname}${url.search}${url.hash}`;
    } else if (url.protocol === "pactara:") {
      path = `/${url.host}${url.pathname}${url.search}${url.hash}`.replace(/^\/+/, "/");
    } else {
      return null;
    }
  }
  if (path === "/" || path === "" || /^\/(\?|#|$)/.test(path)) return null;
  return path;
}
