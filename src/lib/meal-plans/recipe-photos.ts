import { RECIPE_PHOTO_SLUGS } from "./recipe-photo-slugs";

const HAS_PHOTO = new Set(RECIPE_PHOTO_SLUGS);

/** A recipe's own photo (public/meal-photos/<slug>.webp), or null when we have none: then the screen keeps its emoji tile. */
export function recipePhotoUrl(slug: string | null | undefined): string | null {
  return slug && HAS_PHOTO.has(slug) ? `/meal-photos/${slug}.webp` : null;
}

/** Drinks in a tall glass are shot from the side, so screens that flip plates must leave these upright. */
export function recipeIsDrink(name: string): boolean {
  return /\b(shake|smoothie)\b/i.test(name) || /^chocolate milk$/i.test(name.trim());
}
