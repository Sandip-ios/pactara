/**
 * The two Homes' code, loaded on demand: a member only downloads the Home
 * their version shows. The launch starts the right one early (launch-start.ts).
 */
export const loadNewHome = () => import("@/components/redesign/NewHome");
export const loadClassicHome = () => import("@/components/home/ClassicHome");
