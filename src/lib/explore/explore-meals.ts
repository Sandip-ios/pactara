/**
 * Discover wall, meals: the small record each tile needs, and the rules that build it from a
 * catalog recipe. Pure. The catalog itself never leaves the server (explore.server.ts).
 */
import { FOODS } from "../meal-quiz";
import type { MealKind, MealRecipe } from "../meal-plans/types";
import { clearedFor } from "./recipe-allergens";

export type MealCode = "b" | "l" | "d" | "s";
export const MEAL_CODE: Record<MealKind, MealCode> = {
  breakfast: "b",
  lunch: "l",
  dinner: "d",
  snack: "s",
};
export const MEAL_CODE_LABEL: Record<MealCode, string> = {
  b: "Breakfast",
  l: "Lunch",
  d: "Dinner",
  s: "Snacks",
};

/** One meal on the wall. Short keys: this list is sent whole (about 500 of them). */
export type WallMeal = {
  /** slug, also the photo's file name */
  s: string;
  /** name */
  n: string;
  t: MealCode;
  /** hands-on minutes */
  m: number;
  /** calories and protein per serving. Never sent to an under-18 account. */
  k?: number;
  p?: number;
  /** main ingredient ("Chicken"), or null */
  i: string | null;
  /** flags: v vegetarian, V vegan, c low carb, g drink in a tall glass (never turned) */
  f: string;
  /** glow color, hex without the # */
  c: string;
  /** saved to the member's meals */
  h?: 1;
};

/** "35 min", "1 hour 15 min", "5 min, plus overnight", "8 hours on low" -> the hands-on minutes. */
export function recipeMinutes(time: string): number {
  const active = time.toLowerCase().split(/,|\+|\bplus\b/)[0] ?? "";
  const hours = Number(active.match(/(\d+)\s*hours?/)?.[1] ?? 0);
  const minutes = Number(active.match(/(\d+)\s*min/)?.[1] ?? 0);
  return hours * 60 + minutes;
}

/** "5 min", "1 hr", "1 hr 15 min". A recipe with nothing to cook reads "No cooking". */
export function minutesLabel(m: number): string {
  if (m <= 0) return "No cooking";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60),
    rest = m % 60;
  return rest ? `${h} hr ${rest} min` : `${h} hr`;
}

const MAIN: [string, RegExp][] = [
  ["Chicken", /\bchicken\b/],
  ["Turkey", /\bturkey\b/],
  ["Beef", /\b(beef|steak|sirloin|brisket|burgers?|meatballs?|chili con carne|bolognese)\b/],
  ["Lamb", /\b(lamb|kofta)\b/],
  ["Pork", /\b(pork|bacon|ham)\b/],
  ["Salmon", /\bsalmon\b/],
  ["Tuna", /\btuna\b/],
  ["Shrimp", /\b(shrimp|prawns?)\b/],
  ["White fish", /\b(cod|haddock|sea bass|trout|mackerel|white fish|fish)\b/],
  ["Tofu", /\btofu\b/],
  ["Tempeh", /\btempeh\b/],
  ["Eggs", /\b(eggs?|omelet(te)?|frittata|scramble|shakshuka)\b/],
  ["Lentils", /\b(lentils?|dal|dhal)\b/],
  ["Chickpeas", /\b(chickpeas?|hummus|falafel)\b/],
  ["Beans", /\b(beans?|edamame)\b/],
  ["Oats", /\b(oats?|oatmeal|porridge|granola)\b/],
  ["Cottage cheese", /\bcottage cheese\b/],
  ["Yogurt", /\b(yogurt|parfait)\b/],
  ["Cheese", /\b(halloumi|paneer|feta|mozzarella|cheese|ricotta)\b/],
  ["Quinoa", /\bquinoa\b/],
  ["Sweet potato", /\bsweet potato(es)?\b/],
  ["Pasta", /\b(pasta|spaghetti|lasagna|noodles?)\b/],
  ["Rice", /\b(rice|paella|risotto)\b/],
  ["Potato", /\bpotato(es)?\b/],
  ["Mushrooms", /\bmushrooms?\b/],
  ["Avocado", /\bavocado\b/],
  ["Banana", /\bbanana\b/],
  ["Berries", /\b(berry|berries|strawberr\w+|blueberr\w+|raspberr\w+)\b/],
  ["Apple", /\b(apples?|pears?)\b/],
  ["Seeds", /\b(seeds?|trail mix)\b/],
];

/** What the dish is mostly made of: the first one its name mentions, else the first on its ingredient list. */
export function mainIngredient(r: Pick<MealRecipe, "name" | "ingredients">): string | null {
  const name = r.name.toLowerCase();
  let best: { label: string; at: number } | null = null;
  for (const [label, re] of MAIN) {
    const at = name.search(re);
    if (at >= 0 && (!best || at < best.at)) best = { label, at };
  }
  if (best) return best.label;
  for (const line of r.ingredients) {
    const text = line.toLowerCase();
    for (const [label, re] of MAIN) if (re.test(text)) return label;
  }
  return null;
}

const DISLIKE: Record<string, RegExp> = {
  Mushrooms: /\bmushrooms?\b/,
  Cilantro: /\bcilantro\b/,
  Onions: /\b(onions?|shallots?|scallions?)\b/,
  Olives: /\bolives?\b/,
  Tomatoes: /\b(tomato(es)?|passata|salsa)\b/,
  Peppers: /\b(peppers?|jalapenos?)\b/,
  Eggplant: /\b(eggplants?|aubergines?)\b/,
  Beets: /\b(beets?|beetroots?)\b/,
  Avocado: /\b(avocados?|guacamole)\b/,
  Broccoli: /\bbroccoli\b/,
  Cauliflower: /\bcauliflower\b/,
  Spinach: /\bspinach\b/,
  Kale: /\bkale\b/,
  Beans: /\b(beans?|edamame)\b/,
  Lentils: /\b(lentils?|dal|dhal)\b/,
  Tofu: /\btofu\b/,
  Salmon: /\bsalmon\b/,
  Tuna: /\btuna\b/,
  Shrimp: /\b(shrimps?|prawns?)\b/,
  Beef: /\b(beef|steaks?|sirloin|brisket|jerky)\b/,
  Pork: /\b(pork|bacon|ham|prosciutto|chorizo|pancetta|salami|pepperoni)\b/,
  Lamb: /\b(lamb|kofta)\b/,
  Turkey: /\bturkey\b/,
  "Cottage cheese": /\bcottage cheese\b/,
  "Greek yogurt": /\bgreek yogurt\b/,
  Oats: /\b(oats?|oatmeal|porridge|granola)\b/,
  Quinoa: /\bquinoa\b/,
  "Sweet potato": /\bsweet potato(es)?\b/,
  Coconut: /\bcoconut\b/,
  "Peanut butter": /\bpeanut\b/,
};

/** Which of the foods members can say they don't like are in this recipe (name, ingredients, steps and notes). */
export function dislikedFoodsIn(
  r: Pick<MealRecipe, "name" | "ingredients" | "steps" | "notes">,
): string[] {
  const text = [r.name, ...r.ingredients, ...r.steps, ...r.notes.map((n) => n.text)]
    .join("\n")
    .toLowerCase()
    // Seasoning and oil are not the vegetable.
    .replace(
      /\b(salt and pepper|black pepper|white pepper|ground pepper|cayenne pepper|pepper to taste|freshly ground pepper)\b/g,
      " ",
    )
    .replace(/\bolive oil\b/g, " ");
  return FOODS.filter((food) => DISLIKE[food]?.test(text) ?? true);
}

/** Every member-facing check in one place: cleared for all they avoid, and nothing they said they don't like. */
export function mealAllowed(
  labels: { contains: readonly string[]; foods: readonly string[] },
  avoid: readonly string[],
  dislikes: readonly string[],
): boolean {
  return (
    clearedFor({ contains: [...labels.contains] }, avoid) &&
    !dislikes.some((d) => labels.foods.includes(d) || !FOODS.includes(d))
  );
}

const AMOUNT =
  /^((?:about |scant |heaped )?[\d½¼¾⅓⅔⅛⅜⅝⅞][\d½¼¾⅓⅔⅛⅜⅝⅞.,/ -]*(?:(?:g|kg|ml|l|litres?|liters?|tbsp|tsp|cups?|oz|lb|cans?|tins?|slices?|scoops?|cloves?|handfuls?|pinch(?:es)?|sprigs?|balls?|fillets?|pieces?|sticks?|bunch(?:es)?|heads?|jars?|sheets?|stalks?|links?)\b)?(?:\s*\([^)]*\))?)\s+(.+)$/i;

/** "200 g (7 oz) chicken breast, sliced" -> amount "200 g (7 oz)", name "Chicken breast, sliced". */
export function ingredientItem(line: string): { name: string; amount: string } {
  const m = line.trim().match(AMOUNT);
  const name = (m ? m[2]! : line).trim();
  return { name: name.charAt(0).toUpperCase() + name.slice(1), amount: m ? m[1]!.trim() : "" };
}

export const HIGH_PROTEIN_G = 30;
export const TILE_PROTEIN_G = 20;

/** Small tile: protein when it has 20 g or more, otherwise the time; the time whenever a time filter is on. Under 18 never has numbers. */
export function mealTileLabel(m: WallMeal, timeFilterOn: boolean): string {
  if (!timeFilterOn && m.p != null && m.p >= TILE_PROTEIN_G) return `${m.p} g protein`;
  return minutesLabel(m.m);
}

/** The one line under the name in More like this. Each entry is one value that must not break. */
export function mealLineParts(m: WallMeal): string[] {
  const parts = [minutesLabel(m.m)];
  if (m.k != null) parts.push(`${m.k.toLocaleString("en-US")} cal`);
  if (m.p != null) parts.push(`${m.p} g protein`);
  if (m.k == null && m.p == null)
    parts.push(MEAL_CODE_LABEL[m.t] === "Snacks" ? "Snack" : MEAL_CODE_LABEL[m.t]);
  return parts;
}

const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
/**
 * Search over the wall's own list, which the server already filtered for this member: a recipe
 * that is not cleared for them is not in it, so it can never be a result. Every typed word must
 * be a word of the name, the main ingredient, the meal type or what the meal is (vegan, low carb,
 * high protein). Names that start with the words come first.
 */
export function searchWallMeals(meals: readonly WallMeal[], query: string): WallMeal[] {
  const words = plain(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  const q = words.join(" ");
  const hits: { meal: WallMeal; rank: number; at: number }[] = [];
  meals.forEach((meal, at) => {
    const name = plain(meal.n);
    const type = MEAL_CODE_LABEL[meal.t];
    const hay = ` ${name} ${plain(meal.i ?? "")} ${type.toLowerCase()} ${type === "Snacks" ? "snack" : ""} ${
      meal.f.includes("V") ? "vegan vegetarian" : meal.f.includes("v") ? "vegetarian" : ""
    } ${meal.f.includes("c") ? "low carb" : ""} ${
      meal.p != null && meal.p >= HIGH_PROTEIN_G ? "high protein" : ""
    } `;
    // Whole words only (also their plural): "glute" must not find gluten-free, "egg" must not find eggplant.
    if (!words.every((w) => hay.includes(` ${w} `) || hay.includes(` ${w}s `) || hay.includes(` ${w}es `)))
      return;
    hits.push({ meal, at, rank: name.startsWith(q) ? 0 : ` ${name} `.includes(` ${q} `) ? 1 : 2 });
  });
  return hits.sort((a, b) => a.rank - b.rank || a.at - b.at).map((h) => h.meal);
}

/**
 * The wall's list as one short piece of text. Sent as plain objects, the app's own wire format
 * wraps every value and the list is about three times the size; on a slow connection that is the
 * difference between the first tiles and a wait.
 */
export function packMeals(meals: readonly WallMeal[]): string {
  return JSON.stringify(
    meals.map((m) => {
      const row: (string | number)[] = [m.s, m.n, m.t, m.m, m.i ?? 0, m.f, m.c, m.h ? 1 : 0];
      // Numbers only when the member may have them.
      if (m.k != null && m.p != null) row.push(m.k, m.p);
      return row;
    }),
  );
}
export function unpackMeals(packed: string): WallMeal[] {
  const rows = JSON.parse(packed) as (string | number)[][];
  return rows.map((r) => ({
    s: String(r[0]),
    n: String(r[1]),
    t: r[2] as MealCode,
    m: Number(r[3]),
    i: r[4] ? String(r[4]) : null,
    f: String(r[5]),
    c: String(r[6]),
    ...(r[7] ? { h: 1 as const } : {}),
    ...(r.length > 9 ? { k: Number(r[8]), p: Number(r[9]) } : {}),
  }));
}

/** Bought foods whose contents differ from brand to brand: [name in the note, in an ingredient line, in an existing label note]. */
const VARIES_BY_BRAND: readonly (readonly [string, RegExp, RegExp])[] = [
  ["chili powder", /\bchill?i powder\b/, /chill?i/],
  ["salsa", /\bsalsa\b/, /salsa/],
  ["guacamole", /\bguacamole\b/, /guac/],
];

/**
 * The foods of this recipe a member should check the label of. Only what is bought: a salsa or
 * guacamole the recipe has you make ("For the salsa: tomatoes, onion", "salsa (tomato, onion,
 * lime)", "homemade") is not, and neither is one the recipe's own label note already covers.
 */
export function brandCheckFoods(r: Pick<MealRecipe, "ingredients" | "notes">): string[] {
  const covered = r.notes
    .filter((n) => /label/i.test(n.label ?? "") || /\blabel\b/i.test(n.text))
    .map((n) => n.text.toLowerCase());
  return VARIES_BY_BRAND.filter(([name, inLine, inNote]) => {
    if (covered.some((text) => inNote.test(text))) return false;
    return r.ingredients.some((raw) => {
      // What comes before a colon names what the line makes; the foods are after it.
      const line = raw.toLowerCase().slice(raw.lastIndexOf(":") + 1);
      const at = line.search(inLine);
      if (at < 0) return false;
      if (name === "chili powder") return true;
      if (/\b(?:homemade|home-made|fresh)\s+(?:\w+\s+)?$/.test(line.slice(0, at))) return false;
      // "salsa (tomato, onion, lime)" lists what goes into it: made, not bought.
      return !/^\w+\s*\([^)]*,/.test(line.slice(at));
    });
  }).map(([name]) => name);
}

/** "chili powder", "chili powder and salsa", "chili powder, salsa and guacamole". */
const listed = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

/**
 * The extra line in a recipe's Notes, for members who avoid something. null when the recipe has
 * none of these foods or the member has no allergy or restriction saved.
 */
export function brandCheckNote(
  r: Pick<MealRecipe, "ingredients" | "notes">,
  avoids: number,
): { label: string; text: string } | null {
  if (avoids < 1) return null;
  const foods = brandCheckFoods(r);
  if (!foods.length) return null;
  return {
    label: "Check the label",
    text: `${listed(foods)} can vary by brand, so make sure it fits what you avoid.`,
  };
}
