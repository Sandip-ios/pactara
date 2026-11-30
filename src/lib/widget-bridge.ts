import { Capacitor } from "@capacitor/core";
import { isNative, nativePlatform } from "./native";
import type { ActiveWorkout } from "./active-workout";
import { runningSnapshot } from "./widget-running";

/**
 * Web side of the iPhone widget. Every call is a safe no-op on the web,
 * Android and App Store builds without the widget bridge.
 */
const PUBLISHED_ORIGIN = "https://pactara.lovable.app";

export function widgetBridgeAvailable(): boolean {
  try {
    return isNative() && nativePlatform() === "ios" && Capacitor.isPluginAvailable("PactaraWidget");
  } catch {
    return false;
  }
}

async function plugin() {
  if (!widgetBridgeAvailable()) return null;
  const { PactaraWidget } = await import("@pactara/widget");
  return PactaraWidget;
}

/** True only in builds that ship the widget (and on iOS 17+, where it runs). */
export async function widgetSupported(): Promise<boolean> {
  try {
    const p = await plugin();
    return p ? (await p.isSupported()).supported : false;
  } catch {
    return false;
  }
}

let reloadTimer: ReturnType<typeof setTimeout> | null = null;
/** Ask WidgetKit to redraw, coalescing bursts (several saves in a row) into one reload. */
export function reloadWidgets(): void {
  if (!widgetBridgeAvailable()) return;
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    void plugin().then((p) => p?.reloadAll()).catch(() => undefined);
  }, 400);
}

function apiBase(): string {
  if (typeof window === "undefined") return PUBLISHED_ORIGIN;
  return window.location.protocol === "https:" ? window.location.origin : PUBLISHED_ORIGIN;
}

/** Signed in on the new version: make sure the App Group holds a widget token. */
export async function ensureWidgetToken(issue: () => Promise<{ token: string }>): Promise<void> {
  const p = await plugin();
  if (!p) return;
  try {
    const { token } = await p.getToken();
    if (token) {
      await p.reloadAll();
      return;
    }
    const fresh = await issue();
    await p.setToken({ token: fresh.token, apiBase: apiBase() });
  } catch (err) {
    console.warn("[widget] token setup failed", err);
  }
}

/** Signed out (or account deleted): revoke the token on the server, then wipe it from the phone. */
export async function clearWidgetToken(): Promise<void> {
  const p = await plugin();
  if (!p) return;
  try {
    const { token } = await p.getToken();
    if (token) {
      await fetch(`${apiBase()}/api/public/widget/revoke`, { method: "POST", headers: { authorization: `Bearer ${token}` } }).catch(() => undefined);
    }
    await p.clearToken();
  } catch (err) {
    console.warn("[widget] token clear failed", err);
  }
}

let lastRunning = "";
/** Mirror the workout running on this phone into the App Group (cleared when it ends). */
export function syncRunningWorkout(w: ActiveWorkout | null): void {
  if (!widgetBridgeAvailable()) return;
  const snap = w ? runningSnapshot(w) : null;
  const key = JSON.stringify(snap);
  if (key === lastRunning) return;
  lastRunning = key;
  void plugin().then((p) => (snap ? p?.setRunningWorkout(snap) : p?.clearRunningWorkout())).catch(() => undefined);
}
