import { explorePhotoUrl } from "@/lib/explore/explore-photos";

/** The full recipe photo. Unlike recipePhotoUrl this needs no list of photos: the server only names recipes that have one. */
declare const __MEAL_PHOTOS_BASE__: string | undefined;
const FULL = typeof __MEAL_PHOTOS_BASE__ === "string" ? __MEAL_PHOTOS_BASE__ : "/meal-photos";
export const mealPhoto = (slug: string) => `${FULL}/${slug}.webp`;
export const mealThumb = (slug: string) => explorePhotoUrl(slug, "s");
