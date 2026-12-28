/**
 * Which of the 30 foods people can say they don't like (FOODS in meal-quiz.ts)
 * a recipe has, from its own name and ingredient lines. The lines are cut into
 * foods by the reader Discover's allergy labels use; this file only says which
 * of its names belong to which food. This is about taste, not safety: allergies
 * never go through here. Pure.
 */
import { readIngredientLine } from "@/lib/explore/recipe-allergens";
import { FOODS } from "@/lib/meal-quiz";

/** The reader's names (singular, lower case) for each food. */
const NAMES: Record<string, string> = {
  Mushrooms: "mushroom",
  Cilantro: "cilantro",
  Onions: "onion|red onion|spring onion|shallot|scallion",
  Olives: "olive|kalamata olive",
  Tomatoes: "tomato|cherry tomato|tomato paste|tomato sauce|tomato puree|sun dried tomato|passata|salsa",
  Peppers: "bell pepper|jalapeno",
  Eggplant: "eggplant",
  Beets: "beet|beetroot",
  Avocado: "avocado|guacamole",
  Broccoli: "broccoli",
  Cauliflower: "cauliflower|cauliflower rice",
  Spinach: "spinach",
  Kale: "kale",
  // "kidney" and "pinto" alone come from "kidney or black beans". Green beans, chickpeas and edamame have names of their own.
  Beans: "bean|black bean|kidney bean|cannellini bean|pinto bean|borlotti bean|white bean|butter bean|baked bean|kidney|pinto|borlotti|cannellini",
  Lentils: "lentil",
  Tofu: "tofu",
  Salmon: "salmon|smoked salmon",
  Tuna: "tuna|tuna steak",
  Shrimp: "shrimp|prawn",
  Beef: "beef|ground beef|beef chuck|beef round|stewing beef|beef jerky|beef sausage|sirloin|sirloin steak|sirloin roast|flank steak|ribeye|rump|brisket",
  Pork: "pork|bacon|ham|prosciutto|chorizo|pancetta|salami|pepperoni|lard|pork chop|pork loin|pork tenderloin|pulled pork|gammon",
  Lamb: "lamb|lamb leg|lamb leg steak|lamb loin chop|lamb shoulder|ground lamb",
  Turkey: "turkey|turkey breast|roast turkey breast|ground turkey|turkey sausage|turkey bacon",
  "Cottage cheese": "cottage cheese",
  "Greek yogurt": "greek yogurt",
  Oats: "oat|rolled oat|oatmeal|porridge oat|oat flour",
  Quinoa: "quinoa",
  "Sweet potato": "sweet potato",
  Coconut: "coconut|coconut milk|coconut yogurt|coconut cream|coconut chip",
  "Peanut butter": "peanut butter",
};
const FOOD_OF = new Map(Object.entries(NAMES).flatMap(([food, names]) => names.split("|").map((n) => [n, food] as const)));

/** The vegetable, not the seasoning: a count or a color before it, more than one, roasted or stuffed, or cut into sticks. */
const PEPPER_VEG = /\bpeppers\b|(?:[\d½¼¾⅓⅔]\s*(?:small |medium |large )?|\b(?:red|green|yellow|orange|roasted|stuffed)\s+)pepper\b|\bpepper\b[^,]*\bsticks\b/i;

/** What one ingredient line, or the recipe's name, has of the 30 foods. */
export function foodsInLine(line: string, isName = false): Set<string> {
  const out = new Set<string>();
  // "Beef chili with no beans", "(no peanuts, fish sauce or egg)"
  const text = line.replace(/\bno [^,()]+/gi, " ").normalize("NFC");
  for (const { name } of readIngredientLine(text).foods) {
    const food = FOOD_OF.get(name);
    if (food) out.add(food);
    // In a dish's name it is always the vegetable: "Beef and pepper stir-fry".
    else if (name === "pepper" && (isName || PEPPER_VEG.test(text))) out.add("Peppers");
    // The fresh leaves. Next to cumin it is the ground spice, which tastes of something else.
    else if (name === "coriander" && !/\bcumin\b|\bground coriander\b/i.test(text)) out.add("Cilantro");
    // "Steak with rice" is beef; tuna and lamb steaks are read as fish and lamb.
    else if (name === "steak" && !/\b(?:tuna|salmon|lamb|pork|turkey|cauliflower) (?:leg |loin )?steaks?\b/i.test(text)) out.add("Beef");
  }
  // "coconut or olive oil" is oil.
  if (/\bcoconut or [a-z ]*oil\b/i.test(text) && !/\bcoconut (?:milk|yogurt|cream|chips?)\b/i.test(text)) out.delete("Coconut");
  return out;
}

type Dish = { name: string; ingredients: readonly string[] };
/** The catalog's recipes never change while the server runs, so each is read once. */
const READ = new WeakMap<Dish, Set<string>>();
function foodsIn(recipe: Dish): Set<string> {
  let has = READ.get(recipe);
  if (!has) READ.set(recipe, (has = new Set([...foodsInLine(recipe.name, true), ...recipe.ingredients.flatMap((l) => [...foodsInLine(l)])])));
  return has;
}

/** The foods of `dislikes` this recipe has, in the order of the list people pick from. */
export function dislikedIn(recipe: Dish, dislikes: readonly string[]): string[] {
  if (!dislikes.length) return [];
  const has = foodsIn(recipe);
  return FOODS.filter((f) => dislikes.includes(f) && has.has(f));
}

const TAG_WORD: Record<string, string> = { Onions: "onion", Tomatoes: "tomato", Peppers: "bell pepper", "Greek yogurt": "Greek yogurt" };
/** "Contains onion and tomato" */
export function containsLine(foods: readonly string[]): string | null {
  const words = foods.map((f) => TAG_WORD[f] ?? f.toLowerCase());
  const last = words.pop();
  return last ? `Contains ${words.length ? `${words.join(", ")} and ` : ""}${last}` : null;
}
