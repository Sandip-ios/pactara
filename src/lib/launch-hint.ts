import type { AppVersion } from "@/lib/app-version";

/**
 * What this device last saw for an account: which Home it uses and whether
 * meal plans were on. Only ever used to start loading the right Home's data
 * early at launch; what the member actually sees is always decided by the
 * fresh answer from the server.
 */
export type LaunchHint = { version: AppVersion; meals: boolean };

const PREFIX = "pactara-launch-hint:";
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function store(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function parseLaunchHint(raw: string | null | undefined): LaunchHint | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { version?: unknown; meals?: unknown } | null;
    if (v?.version !== "new" && v?.version !== "classic") return null;
    return { version: v.version, meals: v.meals === true };
  } catch {
    return null;
  }
}

export function readLaunchHint(userId: string, s: Store | null = store()): LaunchHint | null {
  try {
    return parseLaunchHint(s?.getItem(PREFIX + userId));
  } catch {
    return null;
  }
}

/** Keeps what is already remembered for the fields not given. */
export function rememberLaunchHint(userId: string, patch: Partial<LaunchHint>, s: Store | null = store()): void {
  try {
    const prev = readLaunchHint(userId, s);
    const version = patch.version ?? prev?.version;
    if (!version) return;
    const next: LaunchHint = { version, meals: patch.meals ?? prev?.meals ?? false };
    if (prev && prev.version === next.version && prev.meals === next.meals) return;
    s?.setItem(PREFIX + userId, JSON.stringify(next));
  } catch {
    /* storage unavailable */
  }
}

export function forgetLaunchHint(userId: string, s: Store | null = store()): void {
  try {
    s?.removeItem(PREFIX + userId);
  } catch {
    /* storage unavailable */
  }
}
