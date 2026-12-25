/**
 * Google Fonts, split so the first paint only waits for what the first screen
 * uses. Inter (the launch wordmark, Home, sign-in) is in the page's head as
 * before. The other families are used deeper in the app (check-in camera, day
 * filters, creator dashboard); their stylesheet is added right after the app
 * mounts, and the creator page asks for its own in its head.
 */
const BASE = "https://fonts.googleapis.com/css2?";
export const FIRST_FONTS_HREF = `${BASE}family=Inter:wght@400;500;600;700;800;900&display=swap`;
export const CREATOR_FONTS_HREF = `${BASE}family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Onest:wght@400;500;600&family=JetBrains+Mono:wght@500&display=swap`;
export const LATER_FONTS_HREF = `${BASE}family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Caveat:wght@600;700&family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Onest:wght@400;500;600&family=JetBrains+Mono:wght@500&family=Bebas+Neue&display=swap`;

const LATER_ID = "pactara-later-fonts";

/** Adds the stylesheet for the fonts beyond the first screen (once). */
export function loadLaterFonts(): void {
  if (typeof document === "undefined" || document.getElementById(LATER_ID)) return;
  const link = document.createElement("link");
  link.id = LATER_ID;
  link.rel = "stylesheet";
  link.href = LATER_FONTS_HREF;
  document.head.appendChild(link);
}
