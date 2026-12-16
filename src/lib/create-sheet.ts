/** Lets any new-version screen open the Create sheet that lives in the bottom tab bar. */
const EVENT = "pactara:open-create";

export function openCreateSheet() {
  window.dispatchEvent(new Event(EVENT));
}

export function onOpenCreateSheet(handler: () => void): () => void {
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
