/**
 * After a publish, an app that was already open asks for page code that no
 * longer exists. Recovery: try the load once more, and only then reload the
 * page where it is (same address, so `from` and Back keep working), without
 * the launch screen. The inline script in SplashScreen.tsx reads
 * SKIP_LAUNCH_KEY; keep the two in sync.
 */
export const CHUNK_RELOAD_KEY = "__chunk_reload_at";
export const CHUNK_RELOAD_GUARD_MS = 10_000;
export const SKIP_LAUNCH_KEY = "__pactara_skip_launch_at";
export const SKIP_LAUNCH_WINDOW_MS = 30_000;
export const CHUNK_RETRY_DELAY_MS = 400;

export function isChunkLoadError(message: string): boolean {
  return /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk \d+ failed/i.test(message);
}

export type ChunkStep = "retry" | "reload" | "show";

/** Retry once per screen; then one reload; never a second reload within the guard. */
export function chunkRecoveryStep(o: { retried: boolean; lastReloadAt: number | null; now: number }): ChunkStep {
  if (!o.retried) return "retry";
  if (o.lastReloadAt && o.now - o.lastReloadAt < CHUNK_RELOAD_GUARD_MS) return "show";
  return "reload";
}

/** Whether a page load should skip the launch screen (a recovery reload just happened). */
export function shouldSkipLaunch(markedAt: number | null, now: number): boolean {
  return markedAt !== null && markedAt > 0 && now - markedAt >= 0 && now - markedAt < SKIP_LAUNCH_WINDOW_MS;
}

/** The next page load within the window is a recovery, not a launch. */
export function noteStaleBuild(): void {
  try { sessionStorage.setItem(SKIP_LAUNCH_KEY, String(Date.now())); } catch { /* private mode */ }
}

export function lastChunkReloadAt(): number | null {
  try { return Number(sessionStorage.getItem(CHUNK_RELOAD_KEY) || 0) || null; } catch { return null; }
}

/** Reload in place: the address (and its `from`) stays, the launch screen is skipped. */
export function reloadKeepingPlace(): void {
  noteStaleBuild();
  try { sessionStorage.setItem(CHUNK_RELOAD_KEY, String(Date.now())); } catch { /* private mode */ }
  window.location.reload();
}

let retriedAt: string | null = null;
/** True the first time a screen asks to retry; false once it already has. */
export function claimChunkRetry(href: string): boolean {
  if (retriedAt === href) return false;
  retriedAt = href;
  return true;
}
export function hasRetriedChunk(href: string): boolean {
  return retriedAt === href;
}

export type ChunkLoadResult = "ok" | "ok-after-retry" | "failed";

/**
 * Load a screen's code, trying once more after a short wait if it did not
 * arrive. Only when both tries fail is the app marked out of date (the reload
 * that follows then skips the launch screen).
 */
export async function loadChunkWithRetry(o: {
  load: () => Promise<unknown> | undefined;
  loaded: () => boolean;
  wait: (ms: number) => Promise<void>;
  onStale: () => void;
}): Promise<ChunkLoadResult> {
  await o.load();
  if (o.loaded()) return "ok";
  await o.wait(CHUNK_RETRY_DELAY_MS);
  await o.load();
  if (o.loaded()) return "ok-after-retry";
  o.onStale();
  return "failed";
}
