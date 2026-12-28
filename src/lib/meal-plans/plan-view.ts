/** Pure rules for the meal plan page: averages, day totals, swaps, groceries and week/day math. */
import type { MealPlanContent, MealPlanEntry, MealPlanSwap, MealRecipe, MealSlot } from "./types";

export const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack1", "snack2"];
export const FRUIT = { kcal: 80, protein_g: 1, carbs_g: 20, fat_g: 0 } as const;

export type Macros = { kcal: number; protein: number; carbs: number; fat: number };

export const usesNetCarbs = (plan: Pick<MealPlanContent, "recipes">) => plan.recipes.some((r) => r.net_carbs_g != null);

const recipeMap = (plan: Pick<MealPlanContent, "recipes">) => new Map(plan.recipes.map((r) => [r.slug, r]));

function entryMacros(e: MealPlanEntry, recipes: Map<string, MealRecipe>, net: boolean): Macros {
  const r = e.recipe_slug ? recipes.get(e.recipe_slug) : undefined;
  if (!r) return { kcal: FRUIT.kcal, protein: FRUIT.protein_g, carbs: FRUIT.carbs_g, fat: FRUIT.fat_g };
  return { kcal: r.kcal ?? 0, protein: r.protein_g ?? 0, carbs: (net ? (r.net_carbs_g ?? r.carbs_g) : r.carbs_g) ?? 0, fat: r.fat_g ?? 0 };
}

export function dayEntries(plan: Pick<MealPlanContent, "entries">, week: number, day: number): MealPlanEntry[] {
  return plan.entries.filter((e) => e.week === week && e.day === day).sort((a, b) => (a.order ?? SLOTS.indexOf(a.slot)) - (b.order ?? SLOTS.indexOf(b.slot)));
}

/** Sum of each slot's per-serving values; a fruit slot counts as about 80 cal, 1 g protein, 20 g carbs. */
export function dayTotals(plan: Pick<MealPlanContent, "entries" | "recipes">, week: number, day: number): Macros {
  const recipes = recipeMap(plan);
  const net = usesNetCarbs(plan);
  return dayEntries(plan, week, day).reduce<Macros>((t, e) => {
    const m = entryMacros(e, recipes, net);
    return { kcal: t.kcal + m.kcal, protein: t.protein + m.protein, carbs: t.carbs + m.carbs, fat: t.fat + m.fat };
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
}

/** Daily average across every day of the plan (calories to the nearest 10). */
export function dailyAverages(plan: Pick<MealPlanContent, "entries" | "recipes" | "weeks" | "days_per_week">): Macros {
  const days = plan.weeks * plan.days_per_week;
  const sum = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  for (let w = 1; w <= plan.weeks; w++) for (let d = 1; d <= plan.days_per_week; d++) {
    const t = dayTotals(plan, w, d);
    sum.kcal += t.kcal; sum.protein += t.protein; sum.carbs += t.carbs; sum.fat += t.fat;
  }
  return { kcal: Math.round(sum.kcal / days / 10) * 10, protein: Math.round(sum.protein / days), carbs: Math.round(sum.carbs / days), fat: Math.round(sum.fat / days) };
}

export const fmtNum = (n: number) => n.toLocaleString("en-US");
export const mealLine = (r: Pick<MealRecipe, "time" | "kcal" | "protein_g">, nutrition = true) => (nutrition ? `${r.time} · ${r.kcal} cal · ${r.protein_g} g protein` : r.time);
export const fruitLine = (nutrition = true) => (nutrition ? `${FRUIT.kcal} cal · ${FRUIT.protein_g} g protein` : "");
export const cap = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/* --------------------------------- dates --------------------------------- */

const toUtc = (iso: string) => { const [y, m, d] = iso.split("-").map(Number); return Date.UTC(y!, m! - 1, d!); };
const toIso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => toIso(toUtc(iso) + n * 86_400_000);
export const daysBetween = (from: string, to: string) => Math.round((toUtc(to) - toUtc(from)) / 86_400_000);
/** 1 = Monday … 7 = Sunday */
export const weekdayOf = (iso: string) => ((new Date(toUtc(iso)).getUTCDay() + 6) % 7) + 1;
export const mondayOf = (iso: string) => addDays(iso, 1 - weekdayOf(iso));
export function localToday(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** Today's plan week: ((days since start) / 7 mod 4) + 1; day = today's weekday. */
export function planToday(startedOn: string, today: string, weeks = 4): { week: number; day: number } {
  const days = Math.max(0, daysBetween(startedOn, today));
  return { week: (Math.floor(days / 7) % weeks) + 1, day: weekdayOf(today) };
}

/** Starting a meal plan while on a different one asks first; otherwise it starts straight away. */
export function mealStartAction(otherActive: { slug: string } | null, slug: string): "confirm" | "start" {
  return otherActive && otherActive.slug !== slug ? "confirm" : "start";
}

/** The calendar date a week/day of the current four-week cycle falls on. */
export function planDate(startedOn: string, today: string, week: number, day: number, weeks = 4): string {
  const days = Math.max(0, daysBetween(startedOn, today));
  const cycleStart = addDays(startedOn, Math.floor(days / (7 * weeks)) * 7 * weeks);
  // Counted from the start's own weekday: a plan from the quiz can start on any day, all others on a Monday.
  return addDays(cycleStart, (week - 1) * 7 + ((day - weekdayOf(startedOn) + 7) % 7));
}

/** The seven days (1 = Monday) in the order this plan's weeks run, from the weekday it started on. */
export const planWeekdays = (startedOn: string): number[] => Array.from({ length: 7 }, (_, i) => ((weekdayOf(startedOn) - 1 + i) % 7) + 1);
/** Meals a day when a plan groups its dishes by meal (2 or 3); null for 3 meals and 2 snacks. */
export function mealsADay(plan: Pick<MealPlanContent, "entries">): number | null {
  const sat = new Set(plan.entries.flatMap((e) => (e.sitting ? [e.sitting] : [])));
  return sat.size || null;
}

/* --------------------------------- swaps --------------------------------- */

const ALLERGY_BY_WORD: Record<string, string[]> = {
  fish: ["Fish"], shellfish: ["Shellfish"], dairy: ["Dairy"], egg: ["Eggs"], eggs: ["Eggs"], soy: ["Soy"],
  gluten: ["Gluten"], sesame: ["Sesame"], mustard: ["Mustard"], nuts: ["Tree nuts", "Peanuts"], nut: ["Tree nuts", "Peanuts"],
  "tree nut": ["Tree nuts"], "tree nuts": ["Tree nuts"], peanut: ["Peanuts"], peanuts: ["Peanuts"],
};
const WORD_BY_ALLERGY: Record<string, string> = {
  Fish: "fish", Shellfish: "shellfish", Dairy: "dairy", Eggs: "egg", Soy: "soy", Gluten: "gluten",
  Sesame: "sesame", Mustard: "mustard", "Tree nuts": "nuts", Peanuts: "nuts",
};
export const ALLERGEN_FOODS: Record<string, string[]> = {
  fish: ["fish", "salmon", "tuna", "cod", "haddock", "trout", "sea bass", "sardine", "mackerel"],
  shellfish: ["shrimp", "prawn", "crab", "mussel", "scallop"],
  dairy: ["milk", "yogurt", "cheese", "butter", "cream", "whey", "feta", "mozzarella", "parmesan", "ricotta", "halloumi", "paneer", "cottage cheese", "sour cream"],
  egg: ["egg"],
  soy: ["tofu", "soy", "tempeh", "edamame"],
};

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Word match, case-insensitive, singular or plural. */
export function mentions(text: string, word: string): boolean {
  const w = word.trim().toLowerCase().replace(/(es|s)$/, "");
  if (!w) return false;
  return new RegExp(`\\b${esc(w)}(e?s)?\\b`, "i").test(text);
}
/** Substring match on whole-word starts (so "salmon" hits "salmon fillet"; plant milk counts as milk). */
const hasFood = (line: string, food: string) => {
  // "Gluten-free" is a safety qualifier, not an ingredient containing gluten.
  const text = food.toLowerCase() === "gluten" ? line.replace(/\bgluten[- ]free\b/gi, "") : line;
  return new RegExp(`\\b${esc(food)}`, "i").test(text);
};
const foodsFor = (word: string) => ALLERGEN_FOODS[word] ?? [word === "nuts" ? "nut" : word];

export type AllergySwap = { kind: "allergy"; word: string; text: string };
export type DislikeSwap = { kind: "dislike"; food: string; text: string };
export type RecipeSwaps = { allergy: AllergySwap[]; dislike: DislikeSwap[]; usedNotes: Set<number> };

const allergyNoteWord = (label: string | null) => label?.match(/^swap for (.+?) allergy/i)?.[1]?.toLowerCase() ?? null;
const stripDot = (s: string) => s.trim().replace(/\.$/, "");

export function recipeSwaps(recipe: MealRecipe, swaps: MealPlanSwap[], allergies: string[], dislikes: string[]): RecipeSwaps {
  const out: RecipeSwaps = { allergy: [], dislike: [], usedNotes: new Set() };
  const covered = new Set<string>();
  recipe.notes.forEach((n, i) => {
    const word = allergyNoteWord(n.label);
    if (!word) return;
    const hits = (ALLERGY_BY_WORD[word] ?? []).filter((a) => allergies.includes(a));
    if (!hits.length) return;
    hits.forEach((a) => covered.add(a));
    out.usedNotes.add(i);
    out.allergy.push({ kind: "allergy", word, text: stripDot(n.text) });
  });
  const lines = recipe.ingredients.join("\n");
  for (const a of allergies) {
    if (covered.has(a)) continue;
    const word = WORD_BY_ALLERGY[a];
    if (!word) continue;
    const row = swaps.find((s) => /\(allergy\)/i.test(s.avoid) && mentions(s.avoid.split("(")[0]!, a.replace(/^tree /i, "")));
    if (!row || !foodsFor(word).some((f) => hasFood(lines, f))) continue;
    if (out.allergy.some((x) => x.word === word)) continue;
    out.allergy.push({ kind: "allergy", word, text: stripDot(row.swap_in) });
  }
  for (const food of dislikes) {
    const row = swaps.find((s) => mentions(s.avoid, food));
    if (row && mentions(lines, food)) out.dislike.push({ kind: "dislike", food, text: row.swap_in.trim() });
  }
  return out;
}

/** The swap text that applies to one ingredient line, or null when the line is unaffected. */
export function ingredientSwap(line: string, sw: RecipeSwaps): string | null {
  const a = sw.allergy.find((x) => foodsFor(x.word).some((f) => hasFood(line, f)));
  if (a) return cap(a.text);
  const d = sw.dislike.find((x) => mentions(line, x.food));
  return d ? cap(d.text) : null;
}

export const hasSwap = (s: RecipeSwaps) => s.allergy.length + s.dislike.length > 0;
export const allergyBanner = (s: AllergySwap) => `Swapped for you: ${cap(s.text)}, because of your ${s.word} allergy.`;
export const dislikeBanner = (s: DislikeSwap) => `You said you don't like ${s.food.toLowerCase()}: ${/[.!]$/.test(s.text) ? s.text : `${s.text}.`}`;

/* ------------------------------- groceries ------------------------------- */

export type GrocerySection = "Swaps for you" | "Produce" | "Protein" | "Dairy and eggs" | "Grains, beans and pantry" | "You probably have these";
export type GroceryItem = { key: string; name: string; amount?: string; swapNote?: string };
/** "Swaps for you" rows are instructions, not things to buy. */
export type SwapInfo = { key: string; text: string; recipes: string[] };
export const GROCERY_ORDER: GrocerySection[] = ["Swaps for you", "Produce", "Protein", "Dairy and eggs", "Grains, beans and pantry", "You probably have these"];

const METRIC = /^(\d+(?:[.,]\d+)?)\s*(kg|g|ml|millilitres?|l|litres?|liters?)\b\.?\s*(\([^)]*\))?\s*/i;
const LEAD = /^(?:[\d½¼¾⅓⅔⅛.,/-]+\s*)+(?:(?:cans?|tins?|jars?|tbsp|tsp|cups?|cloves?|slices?|links?|leaves|leaf|sticks?|scoops?|handfuls?|bunch(?:es)?|heads?|pinch(?:es)?|small|medium|large|each)\b\s*)*(?:\([^)]*\)\s*)?(?:of\s+)?/i;

export type ParsedLine = { key: string; name: string; grams?: number; ml?: number; qty?: number };

const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75, "⅓": 1 / 3, "⅔": 2 / 3, "⅛": 0.125 };
const COUNT = /^(\d+(?:\.\d+)?)?\s*([½¼¾⅓⅔⅛]|\d+\/\d+)?(?=[\s½¼¾⅓⅔⅛]|$)/;
/** Leading count of a line: "1½ onions" → 1.5, "½ onion" → 0.5, "2 bell peppers" → 2, "1 1/2 cups" → 1.5. */
export function leadingCount(line: string): number | undefined {
  const m = line.trim().match(COUNT);
  if (!m || (!m[1] && !m[2])) return undefined;
  let n = m[1] ? Number(m[1]) : 0;
  if (m[2]) n += FRACTIONS[m[2]] ?? (() => { const [a, b] = m[2]!.split("/").map(Number); return b ? a! / b : 0; })();
  return n > 0 ? n : undefined;
}
/** Volume measures do not count individual things; word units such as cloves do. */
const VOLUME_UNIT = /\b(tbsp|tsp|cups?|scoops?|handfuls?|pinch(?:es)?)\b/i;
const singular = (w: string) => w === "leaves" ? "leaf" : w.replace(/ies$/, "y").replace(/(o)es$/, "$1").replace(/(?<!s)s$/, "");
const isBerries = (key: string) => /^(?:mixed |frozen |fresh )*berry$/.test(key);

/** Split shopping ingredients, not commas inside measures or preparation instructions. */
export function splitIngredients(line: string): string[] {
  const clean = line.replace(/\([^)]*\)/g, "")
    .replace(/unsweetened,\s*/gi, "unsweetened ")
    .replace(/^(?:dressing|sauce|marinade|topping|to serve|taco seasoning|shawarma spice|chimichurri):\s*/i, "")
    .replace(/juice and zest of/gi, "juice of")
    .replace(/\s+mixed with\s+(?=[\d½¼¾⅓⅔⅛])/gi, ", ");
  return clean.split(/\s+and\s+|,(?!\d)/i).map((s) => s.trim().replace(/^plus\s+/i, ""))
    .filter((s) => s && !/^(?:(?:finely |thinly )?(?:sliced|diced|chopped|halved|quartered|cubed|grated|minced|rinsed|drained|blended|spiralized|mashed)(?:\s|$)|cut into|about \d|fresh or frozen|gluten-free(?:\s|$)|pork-free(?:\s|$))/i.test(s));
}

/** "150 g (5 oz) salmon fillet" → salmon fillet, 150 g. Lines without a metric amount carry only the name. */
export function parseIngredient(line: string): ParsedLine {
  let rest = line.trim();
  let grams: number | undefined; let ml: number | undefined;
  const m = rest.match(METRIC);
  if (m) {
    const n = Number(m[1]!.replace(",", "."));
    const u = m[2]!.toLowerCase();
    if (u === "g") grams = n; else if (u === "kg") grams = n * 1000; else if (u.startsWith("m")) ml = n; else ml = n * 1000;
    rest = rest.slice(m[0].length);
  }
  let qty: number | undefined;
  if (!m) {
    const n = leadingCount(rest);
    if (n != null) qty = VOLUME_UNIT.test(rest) ? 1 : n;
    rest = rest.replace(LEAD, "");
  }
  rest = rest.replace(/^[^:]*:\s*/, (p) => (/^(dressing|sauce|marinade|topping|to serve)/i.test(p) ? "" : p));
  const name = rest.split(",")[0]!
    .replace(/\(.*$/, "")
    .replace(/^(?:juice(?: and zest)? of |(?:small |large )?bunch of |pinch of |handful of |ripe |dry |plain |unsweetened |unflavou?red or vanilla |lean )+/i, "")
    .replace(/\s+to serve$/i, "")
    .replace(/\s+for the (?:pan|chicken)$/i, "")
    .replace(/\s+/g, " ").trim();
  const juiceCount = leadingCount(name);
  const cleanName = juiceCount == null ? name : name.replace(LEAD, "");
  const key = cleanName.toLowerCase().split(" ").map((w, i, a) => (i === a.length - 1 ? singular(w) : w)).join(" ");
  if (/^(?:garlic|garlic clove)$/.test(key)) return { key: "garlic clove", name: "Garlic clove", grams, ml, qty: qty ?? 1 };
  if (isBerries(key)) return { key: "berries", name: "Berries", grams, ml, qty };
  return { key, name: cap(cleanName), grams, ml, qty: qty ?? juiceCount };
}

const STAPLES = /\b(oil|salt|pepper(?!s)|spices?|seasoning|cumin|paprika|chili powder|chilli powder|chili flakes|chilli flakes|oregano|cinnamon|thyme|rosemary|turmeric|cayenne|coriander|bay leaf|bay leaves|curry powder|garam masala|ras el hanout|herbs|italian herbs|garlic powder|onion powder|baking powder|baking soda|vinegar|broth cube|stock cube|bouillon|water|ice|cooking spray)\b/i;
const NOT_STAPLE = /\b(bell pepper|peppers|red pepper|green pepper|pepper or cucumber|jalape)/i;
const PROTEIN = /\b(chicken|turkey|beef|steak|sirloin|lamb|pork|sausage|salmon|tuna|cod|haddock|trout|sea bass|sardine|mackerel|fish|shrimp|prawn|crab|mussel|scallop|tofu|tempeh|edamame|seitan|protein powder|pea protein|whey)\b/i;
const DAIRY = /\b(milk|yogurt|yoghurt|cheese|butter|cream|egg|eggs|kefir|feta|mozzarella|parmesan|ricotta|halloumi|paneer|skyr|quark)\b/i;
const PRODUCE = /\b(apple|pear|banana|orange|berr|lemon|lime|avocado|tomato|onion|shallot|garlic|ginger|pepper|cucumber|carrot|broccoli|cauliflower|spinach|kale|lettuce|salad leaves|brussels sprout|parsnip|arugula|rocket|zucchini|courgette|squash|potato|beet|mushroom|asparagus|green bean|pea\b|celery|cabbage|eggplant|aubergine|herb|parsley|cilantro|coriander|basil|mint|dill|chive|scallion|spring onion|leek|radish|fruit|mango|pineapple|grape|melon|kiwi|cherr|date|fig|olive)/i;

export function grocerySection(name: string): GrocerySection {
  if (/\b(tuna|salmon|chicken|beef)\b/i.test(name)) return "Protein";
  if (STAPLES.test(name) && !NOT_STAPLE.test(name) && !/\b(seed butter|nut butter)\b/i.test(name)) return "You probably have these";
  if (PROTEIN.test(name)) return "Protein";
  if (DAIRY.test(name) && !/\b(seed butter|nut butter|peanut butter|coconut milk|cocoa butter)\b/i.test(name)) return "Dairy and eggs";
  if (PRODUCE.test(name)) return "Produce";
  return "Grains, beans and pantry";
}

export function fmtAmount(grams?: number, ml?: number): string | undefined {
  const r = (n: number) => String(Math.round(n * 10) / 10);
  if (grams) return grams >= 1000 ? `${r(grams / 1000)} kg` : `${Math.round(grams)} g`;
  if (ml) return ml >= 1000 ? `${r(ml / 1000)} litres` : `${Math.round(ml)} ml`;
  return undefined;
}

/** A batch recipe is bought once per cook: ceil(non-leftover entries / servings). */
export function weekCooks(plan: Pick<MealPlanContent, "entries" | "recipes">, week: number): Map<string, number> {
  const uses = new Map<string, number>();
  for (const e of plan.entries) if (e.week === week && e.recipe_slug && !e.leftovers) uses.set(e.recipe_slug, (uses.get(e.recipe_slug) ?? 0) + 1);
  const recipes = recipeMap(plan);
  const out = new Map<string, number>();
  for (const [slug, n] of uses) out.set(slug, Math.ceil(n / Math.max(1, recipes.get(slug)?.servings ?? 1)));
  return out;
}

/** A berries fruit snack counts as 150 g. */
export const FRUIT_BERRIES_G = 150;

export type GrocerySectionList = { section: GrocerySection; items: GroceryItem[] }[];

export function buildGroceries(plan: MealPlanContent, week: number, allergies: string[] = [], dislikes: string[] = []): GrocerySectionList {
  return buildGroceryList(plan, week, allergies, dislikes).sections;
}

export function buildGroceryList(plan: MealPlanContent, week: number, allergies: string[] = [], dislikes: string[] = []): { swaps: SwapInfo[]; sections: GrocerySectionList } {
  const cooks = weekCooks(plan, week);
  const recipes = recipeMap(plan);
  const merged = new Map<string, { name: string; grams: number; ml: number; count: number; section: GrocerySection }>();
  const add = (p: ParsedLine, times: number) => {
    const k = p.key; if (!k) return;
    const cur = merged.get(k) ?? { name: p.name, grams: 0, ml: 0, count: 0, section: grocerySection(p.name) };
    if (p.grams) cur.grams += p.grams * times; else if (p.ml) cur.ml += p.ml * times; else cur.count += (p.qty ?? 1) * times;
    merged.set(k, cur);
  };
  const swapItems = new Map<string, SwapInfo>();
  const addSwap = (key: string, text: string, recipe: string) => {
    const s = swapItems.get(key) ?? { key, text, recipes: [] };
    if (!s.recipes.includes(recipe)) s.recipes.push(recipe);
    swapItems.set(key, s);
  };
  for (const [slug, times] of cooks) {
    const r = recipes.get(slug); if (!r) continue;
    const sw = recipeSwaps(r, plan.swaps, allergies, dislikes);
    const drop = sw.allergy.flatMap((a) => foodsFor(a.word));
    for (const a of sw.allergy) addSwap(`allergy:${cap(a.text).toLowerCase()}`, cap(a.text), r.name);
    for (const d of sw.dislike) addSwap(`dislike:${d.food.toLowerCase()}`, `You don't like ${d.food.toLowerCase()}: ${d.text.replace(/\.$/, "")}`, r.name);
    for (const line of r.ingredients.flatMap(splitIngredients)) {
      if (drop.some((f) => hasFood(line, f))) continue;
      add(parseIngredient(line), times);
    }
  }
  for (const e of plan.entries) {
    if (e.week !== week || e.recipe_slug) continue;
    const key = singular(e.label.trim().toLowerCase());
    if (isBerries(key)) add({ key: "berries", name: "Berries", grams: FRUIT_BERRIES_G }, 1);
    else add({ key, name: cap(key) }, 1);
  }
  const sections = new Map<GrocerySection, GroceryItem[]>();
  const push = (s: GrocerySection, item: GroceryItem) => sections.set(s, [...(sections.get(s) ?? []), item]);
  for (const [k, v] of merged) {
    const metric = fmtAmount(v.grams, v.ml);
    const n = Math.ceil(v.count - 1e-9);
    const amount = metric ? (v.count ? `${metric} + ×${n}` : metric) : v.section === "You probably have these" ? undefined : `×${n}`;
    // Counted-only items read in singular with the count on the right ("Bell pepper ×6").
    const name = !metric && v.count && v.section !== "You probably have these" ? cap(k) : v.name;
    push(v.section, { key: k, name, amount });
  }
  return { swaps: [...swapItems.values()], sections: GROCERY_ORDER.filter((s) => sections.has(s)).map((s) => ({ section: s, items: sections.get(s)! })) };
}

/* --------------------------------- emoji --------------------------------- */

const EMOJI: [RegExp, string, string][] = [
  [/roll-?up|cucumber/i, "🥒", "#DCFCE7"],
  [/salmon|fish|cod|tuna|trout|haddock|sea bass|sardine|mackerel/i, "🐟", "#DBEAFE"],
  [/shrimp|prawn|crab|scallop|mussel/i, "🍤", "#FFE4E6"],
  [/oat|porridge|granola|muesli/i, "🥣", "#EDE9FE"],
  [/pancake|waffle/i, "🥞", "#FEF3C7"],
  [/egg|omelet|frittata|shakshuka/i, "🍳", "#FEF9C3"],
  [/smoothie|shake/i, "🥤", "#FCE7F3"],
  [/yogurt|parfait|skyr|chia pudding/i, "🍨", "#EDE9FE"],
  [/taco|burrito|fajita/i, "🌮", "#FEF3C7"],
  [/wrap|pita/i, "🌯", "#FEF3C7"],
  [/burger/i, "🍔", "#FFEDD5"],
  [/curry|dal|dhal/i, "🍛", "#FEF3C7"],
  [/soup|stew|chili|chilli/i, "🍲", "#FFEDD5"],
  [/pasta|spaghetti|noodle/i, "🍝", "#FFEDD5"],
  [/pizza/i, "🍕", "#FFEDD5"],
  [/steak|beef|kofta|lamb/i, "🥩", "#FEE2E2"],
  [/chicken|turkey/i, "🍗", "#FFEDD5"],
  [/apple|pear/i, "🍎", "#FEE2E2"],
  [/banana/i, "🍌", "#FEF9C3"],
  [/orange/i, "🍊", "#FFEDD5"],
  [/berr/i, "🫐", "#EDE9FE"],
  [/salad|bowl/i, "🥗", "#DCFCE7"],
  [/tofu|tempeh|edamame/i, "🥢", "#DCFCE7"],
  [/hummus|bean|lentil|chickpea/i, "🫘", "#FEF3C7"],
  [/nut|seed|trail/i, "🥜", "#FEF3C7"],
];
export function mealEmoji(name: string): { emoji: string; tint: string } {
  const hit = EMOJI.find(([re]) => re.test(name));
  return hit ? { emoji: hit[1], tint: hit[2] } : { emoji: "🍽️", tint: "#F0EDE8" };
}
export const DIET_EMOJI: Record<string, string> = { classic: "🥗", flexitarian: "🥙", pescatarian: "🐟", vegetarian: "🥕", vegan: "🌱", paleo: "🥩", "low-carb": "🥑", keto: "🥑" };

const PLAN_NUMBER_KEYS = ["kcal", "protein_g", "carbs_g", "fat_g", "net_carbs_g"] as const;
/** The plan as sent to a viewer: under-18 (canSeeNutrition false) gets recipes without any calorie or macro field. */
export function planForViewer(plan: MealPlanContent, canSeeNutrition: boolean): MealPlanContent {
  if (canSeeNutrition) return plan;
  return { ...plan, recipes: plan.recipes.map((r) => recipeForViewer(r, false)) };
}
/** One recipe as sent to a viewer: without any calorie or macro field for under 18. */
export function recipeForViewer(recipe: MealRecipe, canSeeNutrition: boolean): MealRecipe {
  if (canSeeNutrition) return recipe;
  const out = { ...recipe };
  for (const k of PLAN_NUMBER_KEYS) delete out[k];
  return out;
}
