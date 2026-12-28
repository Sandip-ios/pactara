/** Light enough for the first screen: is there a quiz to go back to, and which screen does this history entry show? */
export const QUIZ_KEY = "pactara-quiz";
/** The "Your plan is saved" page. */
export const SAVED_KEY = "pactara-quiz-saved";
export function savedQuizStep(): string | null {
  try {
    const raw = localStorage.getItem(QUIZ_KEY);
    const step = raw ? (JSON.parse(raw) as { step?: unknown }).step : null;
    return typeof step === "string" ? step : null;
  } catch { return null; }
}
export function historyStep(state: unknown): string | null {
  const step = state && typeof state === "object" ? (state as { quizStep?: unknown }).quizStep : null;
  return typeof step === "string" ? step : null;
}
/**
 * Each screen is a history entry of the same address, so the phone's Back goes
 * one question back and the address never says anything about the visitor. The
 * browser's own function is used, not the router's: a router move would count
 * every question as another page view.
 */
export function writeHistory(step: string, replace = false): void {
  const state = { ...(window.history.state as object | null), quizStep: step };
  try { (replace ? History.prototype.replaceState : History.prototype.pushState).call(window.history, state, ""); } catch { /* too many moves at once in some browsers */ }
}
