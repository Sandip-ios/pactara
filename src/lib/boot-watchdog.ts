/** Mirrors the inline boot watchdog in SplashScreen's SCRIPT (which runs before the bundle). */
export const BOOT_RELOAD_KEY = "__pactara_boot_reload_at";
export const BOOT_RELOAD_GUARD_MS = 60_000;

export function shouldBootReload(o: {
  mounted: boolean;
  online: boolean;
  lastReloadAt: number | null;
  now: number;
}): boolean {
  if (o.mounted || !o.online) return false;
  if (o.lastReloadAt && o.now - o.lastReloadAt < BOOT_RELOAD_GUARD_MS) return false;
  return true;
}
