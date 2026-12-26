/**
 * Addresses of the small recipe photos (scripts/make-small-photos.ts). In a build they sit in a
 * folder under /assets/ that the phone keeps for a year (scripts/photo-addresses.ts); the plain
 * folders in public/ serve the preview. No list of photos lives in the app's code: the wall only
 * ever asks for recipes the server sent.
 */
declare const __MEAL_PHOTOS_S_BASE__: string | undefined;
declare const __MEAL_PHOTOS_M_BASE__: string | undefined;
const SMALL =
  typeof __MEAL_PHOTOS_S_BASE__ === "string" ? __MEAL_PHOTOS_S_BASE__ : "/meal-photos-s";
const MEDIUM =
  typeof __MEAL_PHOTOS_M_BASE__ === "string" ? __MEAL_PHOTOS_M_BASE__ : "/meal-photos-m";

/** s: 260px for small tiles (about 8 KB). m: 520px for big tiles and the swiper (about 23 KB). */
export function explorePhotoUrl(slug: string, size: "s" | "m"): string {
  return `${size === "s" ? SMALL : MEDIUM}/${slug}.webp`;
}

/** The optional 720px meal upgrade never competes with a member's data saver or a 2G connection. */
export type MealPhotoConnection = { saveData?: boolean; effectiveType?: string };
export function canLoadSharpMealPhoto(connection: MealPhotoConnection | undefined): boolean {
  return !connection?.saveData && !connection?.effectiveType?.includes("2g");
}
