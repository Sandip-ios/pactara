import { RECIPE_PHOTO_SLUGS } from "./recipe-photo-slugs";

const HAS_PHOTO = new Set(RECIPE_PHOTO_SLUGS);

/**
 * In a build the photos are served from a folder under /assets/ that the phone keeps for a year and that is
 * renamed whenever a photo changes (scripts/photo-addresses.ts). The plain /meal-photos addresses
 * keep working for anything that left the app (links, notifications, widgets, emails).
 */
declare const __MEAL_PHOTOS_BASE__: string | undefined;
const STABLE_MEAL_PHOTOS = "/meal-photos";
const BASE = typeof __MEAL_PHOTOS_BASE__ === "string" ? __MEAL_PHOTOS_BASE__ : STABLE_MEAL_PHOTOS;

/** A recipe's own photo (public/meal-photos/<slug>.webp, kept on the phone for a year in a build), or null when we have none: then the screen keeps its emoji tile. */
export function recipePhotoUrl(slug: string | null | undefined): string | null {
  return slug && HAS_PHOTO.has(slug) ? `${BASE}/${slug}.webp` : null;
}

/** Drinks in a tall glass are shot from the side, so screens that flip plates must leave these upright. */
export function recipeIsDrink(name: string): boolean {
  return /\b(shake|smoothie)\b/i.test(name) || /^chocolate milk$/i.test(name.trim());
}
