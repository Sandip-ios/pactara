import { describe, expect, it } from "vitest";
import { shouldBootReload, BOOT_RELOAD_KEY } from "../boot-watchdog";
import { SCRIPT } from "@/components/SplashScreen";

const now = 1_000_000_000;
describe("shouldBootReload", () => {
  it("mounted -> no", () => expect(shouldBootReload({ mounted: true, online: true, lastReloadAt: null, now })).toBe(false));
  it("offline -> no", () => expect(shouldBootReload({ mounted: false, online: false, lastReloadAt: null, now })).toBe(false));
  it("reloaded 30s ago -> no", () => expect(shouldBootReload({ mounted: false, online: true, lastReloadAt: now - 30_000, now })).toBe(false));
  it("reloaded 2 min ago -> yes", () => expect(shouldBootReload({ mounted: false, online: true, lastReloadAt: now - 120_000, now })).toBe(true));
  it("never reloaded -> yes", () => expect(shouldBootReload({ mounted: false, online: true, lastReloadAt: null, now })).toBe(true));
});

describe("inline watchdog script", () => {
  it("keeps delay, key and mounted check in sync", () => {
    expect(SCRIPT).toContain("8000-performance.now()");
    expect(SCRIPT).toContain(BOOT_RELOAD_KEY);
    expect(SCRIPT).toContain("window.__pactaraMounted===true");
    expect(SCRIPT).toContain("60000");
    expect(SCRIPT.indexOf("__pactaraMounted")).toBeLessThan(SCRIPT.indexOf("if(!el)"));
  });
});
