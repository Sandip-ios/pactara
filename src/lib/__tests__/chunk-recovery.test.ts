import { describe, expect, it } from "vitest";
import { CHUNK_RELOAD_GUARD_MS, SKIP_LAUNCH_KEY, SKIP_LAUNCH_WINDOW_MS, chunkRecoveryStep, claimChunkRetry, loadChunkWithRetry, hasRetriedChunk, isChunkLoadError, shouldSkipLaunch } from "../chunk-recovery";
import { SCRIPT } from "@/components/SplashScreen";

const now = 1_000_000_000;

describe("isChunkLoadError", () => {
  it("matches each browser's wording for page code that failed to load", () => {
    for (const m of [
      "Failed to fetch dynamically imported module: https://x/assets/post-abc.js",
      "error loading dynamically imported module",
      "Importing a module script failed.",
      "Loading chunk 12 failed.",
    ]) expect(isChunkLoadError(m)).toBe(true);
  });
  it("ignores ordinary errors", () => {
    expect(isChunkLoadError("Could not load Home")).toBe(false);
    expect(isChunkLoadError("")).toBe(false);
  });
});

describe("chunkRecoveryStep", () => {
  it("first failure: retry the load, no reload", () => {
    expect(chunkRecoveryStep({ retried: false, lastReloadAt: null, now })).toBe("retry");
    expect(chunkRecoveryStep({ retried: false, lastReloadAt: now - 1000, now })).toBe("retry");
  });
  it("still failing after the retry: reload once", () => {
    expect(chunkRecoveryStep({ retried: true, lastReloadAt: null, now })).toBe("reload");
    expect(chunkRecoveryStep({ retried: true, lastReloadAt: now - CHUNK_RELOAD_GUARD_MS - 1, now })).toBe("reload");
  });
  it("never reloads twice in a row", () => {
    expect(chunkRecoveryStep({ retried: true, lastReloadAt: now - 2000, now })).toBe("show");
  });
});

describe("retry claim", () => {
  it("is granted once per screen", () => {
    expect(hasRetriedChunk("/post/p1?from=%2Fhome")).toBe(false);
    expect(claimChunkRetry("/post/p1?from=%2Fhome")).toBe(true);
    expect(hasRetriedChunk("/post/p1?from=%2Fhome")).toBe(true);
    expect(claimChunkRetry("/post/p1?from=%2Fhome")).toBe(false);
    expect(claimChunkRetry("/post/p2")).toBe(true);
  });
});

describe("launch screen after a recovery reload", () => {
  it("is skipped only within the window", () => {
    expect(shouldSkipLaunch(now - 1000, now)).toBe(true);
    expect(shouldSkipLaunch(now - SKIP_LAUNCH_WINDOW_MS - 1, now)).toBe(false);
    expect(shouldSkipLaunch(null, now)).toBe(false);
    expect(shouldSkipLaunch(0, now)).toBe(false);
  });
  it("inline launch script reads the same key and window", () => {
    expect(SCRIPT).toContain(SKIP_LAUNCH_KEY);
    expect(SCRIPT).toContain(`<${SKIP_LAUNCH_WINDOW_MS}`);
    expect(SCRIPT).toContain("skip)&&!entry");
  });
});

describe("loadChunkWithRetry", () => {
  const run = (outcomes: boolean[]) => {
    let calls = 0;
    let ok = false;
    let stale = 0;
    const waits: number[] = [];
    return loadChunkWithRetry({
      load: async () => { ok = outcomes[calls] ?? false; calls += 1; },
      loaded: () => ok,
      wait: async (ms) => { waits.push(ms); },
      onStale: () => { stale += 1; },
    }).then((result) => ({ result, calls, stale, waits }));
  };
  it("loads once when the code arrives", async () => {
    expect(await run([true])).toEqual({ result: "ok", calls: 1, stale: 0, waits: [] });
  });
  it("tries exactly once more, after a short wait", async () => {
    expect(await run([false, true])).toEqual({ result: "ok-after-retry", calls: 2, stale: 0, waits: [400] });
  });
  it("marks the app out of date only when both tries fail", async () => {
    expect(await run([false, false, true])).toEqual({ result: "failed", calls: 2, stale: 1, waits: [400] });
  });
});
