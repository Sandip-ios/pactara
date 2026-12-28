/** What the first screen needs to know about a visit: the device and the campaign. Small and pure. */

/* ---------------------------------- device --------------------------------- */

export type Device = "iphone" | "ipad" | "android" | "computer" | "unknown";
/** From the browser. An iPad asks for desktop pages and then says it is a Mac, but no Mac has a touch screen. */
export function detectDevice(nav: { userAgent?: string | undefined; platform?: string | undefined; maxTouchPoints?: number | undefined }): Device {
  const ua = nav.userAgent ?? "";
  const touch = (nav.maxTouchPoints ?? 0) > 1;
  if (/android/i.test(ua)) return "android";
  if (/iphone|ipod/i.test(ua)) return "iphone";
  if (/ipad/i.test(ua)) return "ipad";
  if (/macintosh|mac os x/i.test(ua) || /^mac/i.test(nav.platform ?? "")) return touch ? "ipad" : "computer";
  if (/windows nt|cros/i.test(ua)) return "computer";
  // A phone set to "desktop site" says Linux, so a Linux touch screen could be either.
  if (/linux|x11/i.test(ua)) return touch ? "unknown" : "computer";
  return "unknown";
}

/* --------------------------------- campaign -------------------------------- */

export const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content"] as const;
export type Utm = Partial<Record<(typeof UTM_KEYS)[number], string>>;
/** The link's campaign tags; anything that looks like an email is dropped. */
export function readUtm(search: string): Utm {
  const q = new URLSearchParams(search);
  const out: Utm = {};
  for (const k of UTM_KEYS) {
    const v = (q.get(k) ?? "").trim().slice(0, 100);
    if (v && !v.includes("@")) out[k] = v;
  }
  return out;
}
