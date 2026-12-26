/**
 * The one Back rule for full screens. With a previous screen in the app, Back
 * returns to it; without one (a cold start on a link or a notification) it
 * goes to the screen's parent, replacing the entry so Back can never loop.
 * `canGoBack` must come from the router (its own history index), never from
 * window.history.length, which also counts pages from before the app.
 */
export type BackStep = "history" | "fallback";

export function backStep(canGoBack: boolean): BackStep {
  return canGoBack ? "history" : "fallback";
}
