/**
 * New version only: the floating bottom nav shows on the four top-level tab
 * screens and nowhere else. Every other screen relies on its back button.
 * Pure, so the rule stays testable; sheets still hide the nav on top of this
 * through `useHideBottomTabs`.
 */
export const BOTTOM_NAV_ROOTS = ["/home", "/discover", "/groups", "/crews", "/profile"] as const;
/** The new Discover wall (part 1, not linked from anywhere yet) scrolls under the same bar. */
const EXTRA_NAV_SCREENS = ["/discover/explore"];

export type BottomNavRoot = (typeof BOTTOM_NAV_ROOTS)[number];

/** Path only, without search or hash, and without trailing slashes. */
function normalizePath(pathname: string): string {
  const path = pathname.split(/[?#]/)[0] ?? "";
  const trimmed = path.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

/** True only on a tab root: /home, /discover, /groups, /crews or /profile. */
export function showsBottomNav(pathname: string): boolean {
  const path = normalizePath(pathname);
  return (BOTTOM_NAV_ROOTS as readonly string[]).includes(path) || EXTRA_NAV_SCREENS.includes(path);
}
