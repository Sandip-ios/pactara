import oatsMedium from "@/assets/welcome-p_oats-medium.webp.asset.json";
import pescMedium from "@/assets/welcome-p_pesc-medium.webp.asset.json";
import classicMedium from "@/assets/welcome-p_classic-medium.webp.asset.json";
import flexMedium from "@/assets/welcome-p_flex-medium.webp.asset.json";
/**
 * The photos drifting behind the welcome page: ones the app already has, in their small sizes
 * (scripts/make-small-photos.ts). In a build each folder sits under /assets/ (scripts/photo-addresses.ts).
 */
declare const __PLAN_PHOTOS_M_BASE__: string | undefined;
declare const __MEAL_PHOTOS_M_BASE__: string | undefined;
declare const __MEAL_PHOTOS_S_BASE__: string | undefined;
declare const __DIET_PHOTOS_S_BASE__: string | undefined;
const PLAN = typeof __PLAN_PHOTOS_M_BASE__ === "string" ? __PLAN_PHOTOS_M_BASE__ : "/plan-photos-m";
const MEAL = typeof __MEAL_PHOTOS_S_BASE__ === "string" ? __MEAL_PHOTOS_S_BASE__ : "/meal-photos-s";
const DIET = typeof __DIET_PHOTOS_S_BASE__ === "string" ? __DIET_PHOTOS_S_BASE__ : "/diet-photos-s";

/** Diet photos from public/plan-setup that get a 400px version in public/diet-photos-s. */
export const WELCOME_DIET_PHOTOS = ["p_oats", "p_pesc", "p_classic", "p_flex"] as const;

/** `x`: where a workout photo's subject sits, left to right in %. Without it the tile is a square meal. */
export type WelcomeTile = { src: string; x?: number };
const workout = (name: string, x: number): WelcomeTile => ({ src: `${PLAN}/${name}.webp`, x });
const diet = (name: (typeof WELCOME_DIET_PHOTOS)[number]): WelcomeTile => ({ src: `${DIET}/${name}.webp` });
const recipe = (slug: string): WelcomeTile => ({ src: `${MEAL}/${slug}.webp` });

const oats = diet("p_oats"), salmon = diet("p_pesc"), steak = diet("p_classic"), flex = diet("p_flex");
const chicken = recipe("chicken-rice-and-roasted-veg-bowl");
const burgers = recipe("turkey-burgers-with-sweet-potato-fries-and-salad");
const muscle = workout("muscle", 50), mobility = workout("mob", 52), strong = workout("strong", 62);
const run = workout("run", 68), ropes = workout("fat", 70), glutes = workout("glutes", 72);

/** `start`: how far the column is pulled up at rest, in px. The last two columns only show on tablets. */
export const WELCOME_COLUMNS: { drift: "up" | "down"; start: number; tiles: WelcomeTile[] }[] = [
  { drift: "up", start: 46, tiles: [oats, muscle, salmon, mobility] },
  { drift: "down", start: 128, tiles: [strong, chicken, run, burgers] },
  { drift: "up", start: 18, tiles: [ropes, steak, glutes, flex] },
  { drift: "down", start: 90, tiles: [salmon, mobility, oats, muscle] },
  { drift: "up", start: 150, tiles: [run, burgers, strong, chicken] },
];

const MEAL_MEDIUM = typeof __MEAL_PHOTOS_M_BASE__ === "string" ? __MEAL_PHOTOS_M_BASE__ : "/meal-photos-m";
const DIET_MEDIUM: Record<string, string> = { p_oats: oatsMedium.url, p_pesc: pescMedium.url, p_classic: classicMedium.url, p_flex: flexMedium.url };
/** Only the computer layout selects these sharper sources. */
export function computerPhoto(tile: WelcomeTile): string {
  const name = tile.src.split("/").pop()?.replace(".webp", "") ?? "";
  return DIET_MEDIUM[name] ?? tile.src.replace(MEAL, MEAL_MEDIUM);
}
/** Same photo objects, with the reference's computer order and starting crops. */
export const COMPUTER_COLUMNS = [
  { ...WELCOME_COLUMNS[0]!, start: 150 },
  { ...WELCOME_COLUMNS[1]!, start: 330 },
  { drift: "up" as const, start: 60, tiles: [flex, { ...ropes, x: 72 }, steak, { ...glutes, x: 74 }] },
];
