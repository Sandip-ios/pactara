/**
 * The one-time "Keep your streak on your home screen" sheet: armed by a
 * new-version check-in, shown once per account on this phone, only in builds
 * that ship the widget.
 */
const DUE_KEY = "pactara:widget-prompt-due";
export const widgetPromptSeenKey = (userId: string) => `pactara:widget-prompt-seen:${userId}`;

export function shouldShowWidgetPrompt(input: { due: boolean; seen: boolean; supported: boolean }): boolean {
  return input.due && input.supported && !input.seen;
}

export const WIDGET_STEPS = [
  "Touch and hold an empty spot on your Home Screen until the apps jiggle.",
  "Tap Edit in the top corner, then Add Widget.",
  "Search for Pactara, pick a size, then tap Add Widget.",
] as const;

function get(key: string): string | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem(key);
  } catch {
    return null;
  }
}
function set(key: string, value: string | null) {
  try {
    if (typeof localStorage === "undefined") return;
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* private mode */
  }
}

export function markWidgetPromptDue() {
  set(DUE_KEY, "1");
}
export function widgetPromptState(userId: string) {
  return { due: get(DUE_KEY) === "1", seen: get(widgetPromptSeenKey(userId)) !== null };
}
export function markWidgetPromptSeen(userId: string) {
  set(widgetPromptSeenKey(userId), new Date().toISOString());
  set(DUE_KEY, null);
}
