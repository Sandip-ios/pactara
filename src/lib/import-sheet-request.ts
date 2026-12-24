/**
 * "Try a different reel": the scanning screen asks for the paste-a-link sheet
 * and then leaves. The sheet opens on the page the member lands on (the one
 * they came from, or Home), not on the import page itself. A request that no
 * page picked up within a few seconds is dropped, so it never pops up later.
 */
export const IMPORT_SHEET_REQUEST_MS = 5000;
export type ImportSheetRequest = { skipShortcode: string | null; at: number };

let pending: ImportSheetRequest | null = null;
const listeners = new Set<() => void>();

/** `skipShortcode` is the reel that just failed: it is not offered again. */
export function requestImportSheet(skipShortcode: string | null, now: number = Date.now()): void {
  pending = { skipShortcode, at: now };
  listeners.forEach((listener) => listener());
}

/** The waiting request, handed out once; null when there is none or it is too old. */
export function takeImportSheetRequest(now: number = Date.now()): ImportSheetRequest | null {
  const request = pending;
  pending = null;
  return request && now - request.at < IMPORT_SHEET_REQUEST_MS ? request : null;
}

export function onImportSheetRequest(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
