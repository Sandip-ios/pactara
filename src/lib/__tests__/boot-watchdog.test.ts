import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOOT_FIRST_CHECK_MS, BOOT_RELOAD_GUARD_MS, BOOT_RELOAD_KEY, BOOT_STALL_MS, BOOT_WATCHDOG_SCRIPT, bootStep, type BootState } from "../boot-watchdog";
import { SCRIPT } from "@/components/SplashScreen";

const now = 1_000_000_000;
const state = (o: Partial<BootState>): BootState => ({ mounted: false, online: true, failed: false, elapsedMs: 20_000, quietMs: 20_000, lastReloadAt: null, now, ...o });

describe("bootStep", () => {
  it("mounted -> stop", () => expect(bootStep(state({ mounted: true }))).toBe("stop"));
  it("offline -> never reloads", () => expect(bootStep(state({ online: false }))).toBe("wait"));
  it("files still arriving at 8s -> waits", () => expect(bootStep(state({ elapsedMs: 8000, quietMs: 300 }))).toBe("wait"));
  it("files still arriving at 40s -> still waits", () => expect(bootStep(state({ elapsedMs: 40_000, quietMs: 2000 }))).toBe("wait"));
  it("nothing arrived for the stall time -> reload", () => expect(bootStep(state({ elapsedMs: 30_000, quietMs: BOOT_STALL_MS }))).toBe("reload"));
  it("a failed script -> reload after the first 8s, not before", () => {
    expect(bootStep(state({ failed: true, elapsedMs: BOOT_FIRST_CHECK_MS - 1, quietMs: 100 }))).toBe("wait");
    expect(bootStep(state({ failed: true, elapsedMs: BOOT_FIRST_CHECK_MS, quietMs: 100 }))).toBe("reload");
  });
  it("reloaded 30s ago -> no second reload", () => expect(bootStep(state({ lastReloadAt: now - 30_000 }))).toBe("stop"));
  it("reloaded 2 min ago -> reload", () => expect(bootStep(state({ lastReloadAt: now - 120_000 }))).toBe("reload"));
});

/** Runs the real inline script against a pretend page. */
function boot(o: { observer?: boolean } = {}) {
  const start = Date.now();
  const stored = new Map<string, string>();
  const listeners: Record<string, ((e: unknown) => void)[]> = {};
  const finished: unknown[] = [];
  let observe: ((list: { getEntries: () => unknown[] }) => void) | null = null;
  const win = {
    __pactaraMounted: false as boolean,
    navigator: { onLine: true },
    performance: { now: () => Date.now() - start, getEntriesByType: () => finished },
    sessionStorage: { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) },
    location: { origin: "https://pactara.lovable.app", reload: vi.fn() },
    setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms),
    addEventListener: (type: string, fn: (e: unknown) => void) => void (listeners[type] ??= []).push(fn),
    PerformanceObserver: o.observer
      ? class { constructor(cb: (list: { getEntries: () => unknown[] }) => void) { observe = cb; } observe() {} }
      : undefined,
  };
  new Function("window", BOOT_WATCHDOG_SCRIPT)(win);
  return {
    win,
    stored,
    /** One more file has finished downloading. */
    fileArrived: () => { finished.push({}); observe?.({ getEntries: () => [{}] }); },
    emit: (type: string, e: unknown) => { for (const fn of listeners[type] ?? []) fn(e); },
  };
}

describe("inline boot watchdog", () => {
  beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(now); });
  afterEach(() => vi.useRealTimers());

  for (const observer of [true, false]) {
    const how = observer ? "resource observer" : "resource list";
    it(`does not reload while files are still arriving (${how})`, () => {
      const page = boot({ observer });
      // A slow connection: a file lands every 3 seconds for a minute, the app has not mounted yet.
      for (let t = 0; t < 60_000; t += 3000) { page.fileArrived(); vi.advanceTimersByTime(3000); }
      expect(page.win.location.reload).not.toHaveBeenCalled();
    });

    it(`reloads once nothing has arrived for the stall time (${how})`, () => {
      const page = boot({ observer });
      for (let t = 0; t < 9000; t += 3000) { page.fileArrived(); vi.advanceTimersByTime(3000); }
      vi.advanceTimersByTime(BOOT_STALL_MS - 4000);
      expect(page.win.location.reload).not.toHaveBeenCalled();
      vi.advanceTimersByTime(5000);
      expect(page.win.location.reload).toHaveBeenCalledTimes(1);
      expect(Number(page.stored.get(BOOT_RELOAD_KEY))).toBeGreaterThan(0);
    });
  }

  it("reloads at 8 seconds when one of the app's scripts failed to load", () => {
    const page = boot();
    page.emit("error", { target: { tagName: "SCRIPT", src: "https://pactara.lovable.app/assets/index-old.js" } });
    for (let t = 0; t < 7000; t += 1000) { page.fileArrived(); vi.advanceTimersByTime(1000); }
    expect(page.win.location.reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2000);
    expect(page.win.location.reload).toHaveBeenCalledTimes(1);
  });

  it("ignores a failed image or another site's stylesheet", () => {
    const page = boot();
    page.emit("error", { target: { tagName: "IMG", src: "https://pactara.lovable.app/x.png" } });
    page.emit("error", { target: { tagName: "LINK", href: "https://fonts.googleapis.com/css2?family=Inter" } });
    for (let t = 0; t < 20_000; t += 2000) { page.fileArrived(); vi.advanceTimersByTime(2000); }
    expect(page.win.location.reload).not.toHaveBeenCalled();
  });

  it("never reloads once the app has mounted, offline, or twice within a minute", () => {
    const mounted = boot();
    vi.advanceTimersByTime(5000);
    mounted.win.__pactaraMounted = true;
    vi.advanceTimersByTime(60_000);
    expect(mounted.win.location.reload).not.toHaveBeenCalled();

    const offline = boot();
    offline.win.navigator.onLine = false;
    vi.advanceTimersByTime(60_000);
    expect(offline.win.location.reload).not.toHaveBeenCalled();

    const again = boot();
    again.stored.set(BOOT_RELOAD_KEY, String(Date.now() - (BOOT_RELOAD_GUARD_MS - 20_000)));
    vi.advanceTimersByTime(60_000);
    expect(again.win.location.reload).not.toHaveBeenCalled();
  });
});

describe("launch screen script", () => {
  it("starts with the watchdog and keeps its key and limits", () => {
    expect(SCRIPT).toContain(BOOT_WATCHDOG_SCRIPT);
    expect(SCRIPT).toContain(BOOT_RELOAD_KEY);
    expect(SCRIPT).toContain(String(BOOT_RELOAD_GUARD_MS));
    expect(SCRIPT.indexOf("__pactaraMounted")).toBeLessThan(SCRIPT.indexOf("if(!el)"));
  });
});
