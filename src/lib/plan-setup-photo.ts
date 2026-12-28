/** Plan setup photo addresses, on their own so a light page can use one without the setup's rules. */
/** In a build these come from a folder under /assets/ that the phone keeps for a year (scripts/photo-addresses.ts). */
declare const __PLAN_SETUP_PHOTOS_BASE__: string | undefined;
const PHOTO_BASE = typeof __PLAN_SETUP_PHOTOS_BASE__ === "string" ? __PLAN_SETUP_PHOTOS_BASE__ : "/plan-setup";
export const photoUrl = (name: string) => `${PHOTO_BASE}/${name}.webp`;
