/**
 * A tapped bottom tab is never silent. While the router is still fetching the
 * tapped tab's code or data it keeps the old screen up; these rules say which
 * tab's own loading state to show on top instead. Pure, so they stay testable.
 */
export const PENDING_TAB_ROOTS = ["/crews", "/profile"] as const;
export type PendingTabRoot = (typeof PENDING_TAB_ROOTS)[number];

/** How long a tab may take before its loading state shows (fast opens never flash it). */
export const TAB_PENDING_DELAY_MS = 100;

/**
 * Code and data Home warms once it is idle, one wave after the other. Every tab
 * the bottom bar can open from Home is on it, so the first tap needs no download
 * and a publish made while the app is open cannot take the tab's code away.
 */
export const HOME_WARM_WAVES = [["/groups", "/activity"], ["/crews", "/profile"]] as const;

function normalize(pathname: string | undefined): string {
  const trimmed = (pathname ?? "").split(/[?#]/)[0]!.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/** The tab whose loading state should cover the old screen, or null. */
export function pendingTabRoot(o: { target: string; shown: string | undefined; version: "new" | "classic" }): PendingTabRoot | null {
  if (o.version !== "new") return null;
  const target = normalize(o.target);
  if (o.shown === undefined || normalize(o.shown) === target) return null;
  return (PENDING_TAB_ROOTS as readonly string[]).includes(target) ? (target as PendingTabRoot) : null;
}
