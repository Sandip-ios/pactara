/** Widget tokens: random, prefixed, stored only as a SHA-256 hash. Works in Workers (Web Crypto). */
export const WIDGET_TOKEN_PREFIX = "pwt_";

export function newWidgetToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return WIDGET_TOKEN_PREFIX + btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function hashWidgetToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** The token from "Authorization: Bearer pwt_…", or null when missing or malformed. */
export function bearerWidgetToken(header: string | null | undefined): string | null {
  const m = /^Bearer\s+(pwt_[A-Za-z0-9_-]{40,60})$/.exec((header ?? "").trim());
  return m ? m[1]! : null;
}

/** last_used_at is written at most every 10 minutes. */
export function shouldTouchToken(lastUsedAt: string | null, now: Date): boolean {
  return !lastUsedAt || now.getTime() - new Date(lastUsedAt).getTime() >= 10 * 60_000;
}
