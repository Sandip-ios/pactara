/**
 * Extra label-check wording for the public quiz. The strict reader decides
 * whether a recipe is flagged; this file only explains what a visitor should
 * check on a package. It never changes Discover's labels or plan matching.
 */
import {
  hasCoconut,
  readIngredientLine,
  recipeLabels,
  type RecipeText,
  type Tag,
} from "@/lib/explore/recipe-allergens";

const PICK_TAGS: Record<string, readonly Tag[]> = {
  Shellfish: ["shellfish"],
  Fish: ["fish"],
  Gluten: ["gluten"],
  Dairy: ["dairy"],
  "Tree nuts": ["treenut"],
  Peanuts: ["peanut"],
  Soy: ["soy"],
  Eggs: ["egg"],
  Sesame: ["sesame"],
  Mustard: ["mustard"],
  "No pork": ["pork"],
  "No alcohol": ["alcohol"],
  Halal: ["pork", "alcohol"],
  Kosher: ["pork", "shellfish", "badfish", "alcohol"],
};

/** Foods whose strict tag means a package/brand choice, not a certain ingredient. */
const LABEL_FOODS = new Set([
  "aioli", "bagel", "baguette", "baked bean", "baking powder", "barbecue sauce", "bbq sauce",
  "beef jerky", "biscuit", "bouillon", "bread", "breadcrumb", "broth", "bun", "burger bun",
  "cajun seasoning", "cereal", "chicken broth", "chicken sausage", "chili seasoning", "chocolate",
  "chocolate chip", "cookie", "cracker", "crispbread", "crouton", "crust", "curry paste", "curry powder",
  "dark chocolate", "deli meat", "dijon", "dijon mustard", "dukkah", "enchilada sauce", "english muffin",
  "fajita seasoning", "five spice", "flatbread", "flour", "garam masala", "gelatin", "gelatine",
  "gnocchi", "granola", "gravy", "hoisin", "hoisin sauce", "hot dog", "hummus", "jerky", "jerk seasoning",
  "ketchup", "kimchi", "lasagna noodle", "lasagna sheet", "mayo", "mayonnaise", "miso", "muesli", "muffin",
  "naan", "noodle", "nut butter", "oat", "oat cream", "oat flour", "oat milk", "pancake", "panko", "pasta",
  "pasta shell", "pesto", "pickle", "pita", "pitta", "plant milk", "plant yogurt", "protein", "protein bar",
  "protein powder", "ranch", "ras el hanout", "roll", "sausage", "seasoning", "shawarma spice", "soy sauce",
  "spice blend", "spice mix", "stock", "stock cube", "sub roll", "taco seasoning", "tamari", "teriyaki",
  "teriyaki sauce", "tortilla", "turkey sausage", "vanilla", "vanilla extract", "vanilla paste", "vegan cheese",
  "vegetable broth", "waffle", "wrap", "worcestershire", "worcestershire sauce", "za'atar", "dairy-free cheese",
  "dairy-free yogurt", "beef broth", "beef sausage", "bone broth", "chicken stock", "beef stock", "vegetable stock",
  "blended flour", "pastry", "sourdough", "whey protein", "vanilla pea protein", "pea protein",
]);

/** These are certain for this pick even when the same food is a label check for another. */
const DIRECT_FOR_PICK: Record<string, readonly string[]> = {
  Dairy: ["whey protein", "casein"],
  Soy: ["soy", "soy milk", "soy yogurt", "soy cream", "soy sauce", "tamari", "miso", "tofu", "tempeh", "edamame", "shelled edamame", "soya"],
  Mustard: ["dijon", "dijon mustard"],
};

const FREE_WORD: Record<string, string> = {
  Shellfish: "shellfish-free",
  Fish: "fish-free",
  Gluten: "gluten-free",
  Dairy: "dairy-free",
  "Tree nuts": "nut-free",
  Peanuts: "peanut-free",
  Soy: "soy-free",
  Eggs: "egg-free",
  Sesame: "sesame-free",
  Mustard: "mustard-free",
  "No pork": "pork-free",
  "No alcohol": "alcohol-free",
  Halal: "halal",
  Kosher: "kosher",
};

const GENERIC_WORD: Record<string, string> = {
  Shellfish: "shellfish",
  Fish: "fish",
  Gluten: "gluten",
  Dairy: "dairy",
  "Tree nuts": "tree nuts",
  Peanuts: "peanuts",
  Soy: "soy",
  Eggs: "eggs",
  Sesame: "sesame",
  Mustard: "mustard",
  "No pork": "pork",
  "No alcohol": "alcohol",
  Halal: "halal",
  Kosher: "kosher",
};

const PLURAL_FOODS = new Set(["baked beans", "breadcrumbs", "burger buns", "oats", "pickles"]);

type Cause = { food: string; line: string; tags: readonly Tag[] };
export type QuizLabelAnalysis = { lines: string[]; conflicts: string[] };

function displayFood(food: string, line: string): string {
  if ((food === "chicken sausage" || food === "turkey sausage") && /turkey or chicken sausages?/i.test(line)) return "turkey or chicken sausage";
  if (["beef broth", "bone broth", "broth", "chicken broth", "chicken stock", "beef stock", "stock", "vegetable broth", "vegetable stock"].includes(food)) return "broth";
  if (["beef jerky", "jerky"].includes(food)) return "jerky";
  if (["protein", "protein powder", "vanilla pea protein", "whey protein"].includes(food)) return "protein powder";
  // "gluten-free oats, blended into flour": what they buy is oats.
  if (food === "flour" && /\boats\b.*\bblended into flour\b/i.test(line)) return "oats";
  if (food === "baked bean") return "baked beans";
  if (food === "breadcrumb") return "breadcrumbs";
  if (food === "burger bun") return "burger buns";
  if (food === "mayonnaise") return "mayo";
  if (food === "oat") return "oats";
  if (food === "pickle") return "pickles";
  if (food === "vanilla extract" || food === "vanilla paste") return "vanilla";
  return food;
}

function foodAliases(food: string, display: string): string[] {
  const aliases = new Set([food, display]);
  if (food.includes("sausage")) aliases.add("sausage");
  if (["broth", "beef broth", "chicken broth", "vegetable broth", "stock", "beef stock", "chicken stock", "vegetable stock"].includes(food)) {
    aliases.add("broth");
    aliases.add("stock");
  }
  if (food.includes("protein")) aliases.add("protein");
  if (food === "baked bean") aliases.add("baked bean");
  if (food === "burger bun") aliases.add("burger bun");
  return [...aliases];
}

const NOTE_PICK: Record<string, RegExp> = {
  Shellfish: /\bshellfish[- ]free\b|\bwithout shellfish\b/i,
  Fish: /\bfish[- ]free\b|\bwithout fish\b/i,
  Gluten: /\bgluten[- ]free\b|\bwithout gluten\b|\bno gluten\b/i,
  Dairy: /\bdairy[- ]free\b|\bwithout dairy\b|\bno dairy\b/i,
  "Tree nuts": /\b(?:tree[- ]?nut|nut)[- ]free\b|\bwithout (?:tree )?nuts?\b/i,
  Peanuts: /\bpeanut[- ]free\b|\bwithout peanuts?\b|\bnut[- ]free\b/i,
  Soy: /\bsoy[- ]free\b|\bwithout soy\b|\bno soy\b/i,
  Eggs: /\begg[- ]free\b|\bwithout eggs?\b|\bno eggs?\b/i,
  Sesame: /\bsesame[- ]free\b|\bwithout sesame\b|\bno sesame\b/i,
  Mustard: /\bmustard\b/i,
  "No pork": /\bpork[- ]free\b|\bwithout pork\b|\bno pork\b/i,
  "No alcohol": /\balcohol[- ]free\b|\bwithout alcohol\b|\bno alcohol\b/i,
  Halal: /\bhalal\b/i,
  Kosher: /\bkosher\b/i,
};

function noteCovers(note: string, food: string, display: string, pick: string): boolean {
  const pattern = NOTE_PICK[pick];
  if (!pattern || !pattern.test(note)) return false;
  return foodAliases(food, display).some((alias) => {
    const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${escaped}s?\\b`, "i").test(note);
  });
}

function directFor(food: string, pick: string): boolean {
  if (DIRECT_FOR_PICK[pick]?.includes(food)) return true;
  return !LABEL_FOODS.has(food);
}

function joinWords(words: readonly string[]): string {
  if (words.length < 2) return words[0] ?? "";
  if (words.length === 2) return `${words[0]} and ${words[1]}`;
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function foodLine(food: string, picks: readonly string[]): string {
  const plural = PLURAL_FOODS.has(food);
  const article = plural ? "" : /^[aeiou]/i.test(food) ? "an " : "a ";
  const verb = plural ? "that are" : "that's";
  return `pick ${article}${food} ${verb} ${joinWords(picks.map((p) => FREE_WORD[p] ?? p.toLowerCase()))}.`;
}

function genericLine(pick: string): string {
  return `check every label for ${GENERIC_WORD[pick] ?? pick.toLowerCase()}.`;
}

/**
 * Explain every strict flag for the visitor's picks. `conflicts` is for the
 * catalog test: a real ingredient (for example milk for Dairy) must not be
 * disguised as a package-label problem.
 */
export function analyzeQuizLabels(recipe: RecipeText, picks: readonly string[]): QuizLabelAnalysis {
  if (!picks.length) return { lines: [], conflicts: [] };
  const labels = recipeLabels([recipe]);
  const ownNotes = recipe.notes.filter((n) => /^label check/i.test(n.label ?? "")).map((n) => n.text);
  const causes: Cause[] = recipe.ingredients.flatMap((line) =>
    readIngredientLine(line).foods.map((f) => ({ food: f.name, line, tags: f.tags })),
  );
  const coconut = [...recipe.ingredients, ...recipe.steps, ...recipe.notes.map((n) => n.text)].some(hasCoconut);
  const additions = new Map<string, { food: string; picks: Set<string> }>();
  const generic = new Set<string>();
  const conflicts = new Set<string>();

  for (const pick of picks) {
    if (!labels.contains.includes(pick)) continue;
    let selected = causes.filter((c) => (PICK_TAGS[pick] ?? []).some((tag) => c.tags.includes(tag)));
    if (pick === "Kosher" && labels.tags.includes("meat") && labels.tags.includes("dairy")) {
      selected = [...selected, ...causes.filter((c) => c.tags.includes("dairy"))];
    }
    if (pick === "Tree nuts") selected = selected.filter((c) => !hasCoconut(c.food));
    if (pick === "Tree nuts" && !selected.length && coconut) continue;

    if (!selected.length) {
      const word = GENERIC_WORD[pick] ?? pick.toLowerCase();
      if (!ownNotes.some((n) => new RegExp(`check every label for ${word}`, "i").test(n))) generic.add(pick);
      continue;
    }

    const direct = selected.filter((c) => directFor(c.food, pick));
    if (direct.length) {
      for (const c of direct) conflicts.add(`${pick}: ${c.food}`);
      continue;
    }
    for (const c of selected) {
      const display = displayFood(c.food, c.line);
      if (ownNotes.some((n) => noteCovers(n, c.food, display, pick))) continue;
      const key = display;
      const current = additions.get(key) ?? { food: display, picks: new Set<string>() };
      current.picks.add(pick);
      additions.set(key, current);
    }
  }

  const lines = [...additions.values()].map((x) => foodLine(x.food, [...x.picks]));
  lines.push(...[...generic].map(genericLine));
  return { lines: [...new Set(lines)], conflicts: [...conflicts] };
}

export function quizLabelLines(recipe: RecipeText, picks: readonly string[]): string[] {
  return analyzeQuizLabels(recipe, picks).lines;
}
