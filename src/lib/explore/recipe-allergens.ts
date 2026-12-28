/**
 * What a recipe contains, for the exact ALLERGIES and RESTRICTIONS members can save.
 *
 * Built from the recipe's own text (ingredients, steps, notes) and nothing else.
 * The rule everywhere: when unsure, it counts as containing it. An ingredient this file
 * does not recognise makes the recipe count as containing everything.
 *
 * How it reads:
 * - Every ingredient line is cut into foods ("2 carrots, 1 onion and garlic" is three; "X or Y"
 *   counts both). Each food must be in FOODS below, or the recipe is not cleared for anything.
 * - Packaged and mixed foods (bread, broth, sauces, sausages, spice mixes, protein powders,
 *   pesto, hummus, mayo) carry every listed allergen that kind of product commonly has,
 *   unless the line itself says "gluten-free", "egg-free", "nut-free", "pork-free" and so on.
 * - Steps, notes and the name are read for foods the ingredient list does not have
 *   ("serve with a slice of toast", "use soy yogurt"): those count too. The name is not read: it describes the dish. Words after "no", "without" or
 *   "instead of" do not, and neither does "X-free".
 * - A "Swap for X allergy" note is written for members who avoid X. It is only skipped when
 *   the recipe already counts as containing X (those members never see the recipe).
 * - "Label check" notes never clear anything: only the wording of the ingredient line does.
 * - A note that sends the member to a different recipe ("have the turkey skillet instead") is not
 *   part of this one.
 */
import { ALLERGIES, RESTRICTIONS } from "../meal-quiz";

export type Tag =
  | "gluten"
  | "dairy"
  | "egg"
  | "soy"
  | "fish"
  | "shellfish"
  | "treenut"
  | "peanut"
  | "sesame"
  | "mustard"
  | "pork"
  | "alcohol"
  | "meat"
  | "badfish"
  | "honey"
  | "rennet";

export const AVOID_VALUES: readonly string[] = [...ALLERGIES, ...RESTRICTIONS];

const g: Tag = "gluten",
  d: Tag = "dairy",
  e: Tag = "egg",
  s: Tag = "soy",
  f: Tag = "fish",
  sh: Tag = "shellfish";
const tn: Tag = "treenut",
  pn: Tag = "peanut",
  se: Tag = "sesame",
  mu: Tag = "mustard",
  pk: Tag = "pork",
  al: Tag = "alcohol",
  mt: Tag = "meat";

/** Baked goods: wheat, and very often egg, milk, soy flour or sesame. */
const BREAD: Tag[] = [g, e, d, s, se];
const PASTA: Tag[] = [g, e];
const SAUSAGE: Tag[] = [mt, pk, g, s, mu, d];
const SPICE_MIX: Tag[] = [g, mu, se];

/** food (singular, lower case) -> what it carries. An empty list is a plain food with none of them. */
const RAW: [string, Tag[]][] = [
  // ---- plain produce, herbs, single spices, pantry basics ----
  ...(
    "apple apricot arugula asparagus avocado banana basil bay|leaf bay beetroot beet bell|pepper pepper berry blackberry blueberry raspberry strawberry " +
    "bok|choy broccoli brussels|sprout butter|lettuce butternut|squash squash cabbage caper carrot cauliflower cauliflower|rice celery cherry|tomato tomato " +
    "chia|seed chickpea chickpea|flour chili chili|flake chili|powder chive cilantro cinnamon coconut coconut|amino coconut|chip coconut|cream coconut|milk " +
    "coconut|oil coconut|yogurt coconut|flour coconut|water coriander corn corn|cob corn|kernel corn|tortilla cornstarch cucumber cumin dill eggplant flaxseed flax garlic " +
    "garlic|powder ginger green|bean bean black|bean kidney|bean cannellini|bean pinto|bean borlotti|bean white|bean butter|bean kidney pinto borlotti cannellini lentil split|pea pea snap|pea herb italian|herb mixed|herb " +
    "kale lemon lettuce romaine|lettuce romaine lime maple|syrup medjool|date date mint mushroom nutmeg nutritional|yeast olive kalamata|olive olive|oil oil avocado|oil " +
    "onion spring|onion red|onion onion|powder oregano paprika smoked|paprika parsley parsnip passata pear pineapple polenta potato baking|potato sweet|potato pumpkin|seed " +
    "quinoa radish raisin rice wild|rice wild|rice|blend rice|cake rice|noodle flat|rice|noodle rosemary saffron sage salad salt sea|salt black|pepper spinach sunflower|seed sunflower|seed|butter " +
    "thyme tomato|paste tomato|sauce turmeric turnip water ice zucchini apple|cider|vinegar balsamic|vinegar wine|vinegar red|wine|vinegar white|wine|vinegar rice|vinegar vinegar " +
    "guacamole salsa hot|sauce cocoa cocoa|powder cacao sweetcorn leek shallot fennel pumpkin plantain mango orange grape melon watermelon kiwi peach plum cherry fig " +
    "cayenne allspice clove cardamom star|anise sumac lemongrass jalapeno scallion celeriac swede rutabaga okra artichoke watercress rocket chard collard endive " +
    "hemp|seed poppy|seed psyllium buckwheat millet amaranth sorghum tapioca arrowroot potato|starch rice|flour corn|flour cornmeal stevia sugar brown|sugar coconut|sugar agave molasses " +
    "paella paella|rice zucchini|noodle courgette|noodle zoodle baking|soda bicarbonate tomato|puree sun|dried|tomato pomegranate cranberry currant sultana prune grapefruit clementine tangerine nectarine edamame|free"
  )
    .split(" ")
    .map((k): [string, Tag[]] => [k.replace(/\|/g, " "), []]),
  ["honey", ["honey"]],
  ["vanilla", [al]],
  ["vanilla extract", [al]],
  ["vanilla bean", []],
  ["vanilla pod", []],
  ["vanilla powder", []],
  ["vanilla paste", [al]],
  ["pickle", [mu]],
  ["gherkin", [mu]],
  ["baked bean", [g, mu]],
  // ---- grains with gluten, baked goods, pasta ----
  ["oat", [g]],
  ["rolled oat", [g]],
  ["oatmeal", [g]],
  ["porridge oat", [g]],
  ["oat milk", [g]],
  ["oat cream", [g]],
  ["oat flour", [g]],
  ["flour", [g]],
  ["blended flour", [g]],
  ["wheat", [g]],
  ["barley", [g]],
  ["rye", [g]],
  ["spelt", [g]],
  ["couscous", [g]],
  ["bulgur", [g]],
  ["semolina", [g]],
  ["farro", [g]],
  ["seitan", [g, s]],
  ["bread", BREAD],
  ["toast", BREAD],
  ["bagel", BREAD],
  ["bun", BREAD],
  ["burger bun", BREAD],
  ["roll", BREAD],
  ["sub roll", BREAD],
  ["baguette", BREAD],
  ["pita", BREAD],
  ["pitta", BREAD],
  ["flatbread", BREAD],
  ["naan", BREAD],
  ["wrap", BREAD],
  ["tortilla", BREAD],
  ["waffle", BREAD],
  ["pancake", BREAD],
  ["crouton", BREAD],
  ["breadcrumb", BREAD],
  ["panko", BREAD],
  ["cracker", BREAD],
  ["crust", BREAD],
  ["pastry", BREAD],
  ["muffin", BREAD],
  ["english muffin", BREAD],
  ["sourdough", BREAD],
  ["crispbread", BREAD],
  ["biscuit", BREAD],
  ["cookie", BREAD],
  ["pasta", PASTA],
  ["spaghetti", PASTA],
  ["penne", PASTA],
  ["fusilli", PASTA],
  ["macaroni", PASTA],
  ["lasagna noodle", PASTA],
  ["lasagna sheet", PASTA],
  ["pasta shell", PASTA],
  ["jumbo pasta shell", PASTA],
  ["noodle", PASTA],
  ["egg noodle", PASTA],
  ["orzo", PASTA],
  ["gnocchi", [g, e, d]],
  ["udon", [g]],
  ["soba", [g]],
  ["ramen", [g, e]],
  ["granola", [g, tn, pn, s, d, se]],
  ["muesli", [g, tn, pn, s, d]],
  ["cereal", [g, tn, pn, s, d]],
  ["protein bar", [g, tn, pn, s, d, e, se]],
  ["baking powder", [g]],
  // ---- dairy ----
  ...(
    "milk chocolate|milk lowfat|chocolate|milk cream heavy|cream double|cream single|cream sour|cream creme|fraiche butter ghee yogurt greek|yogurt skyr kefir quark whey cheese cheddar feta " +
    "mozzarella mozzarella|pearl mozzarella|string|cheese string|cheese halloumi paneer ricotta cotija swiss swiss|cheese blue|cheese goat|cheese cream|cheese cottage|cheese " +
    "vegetarian|cheese vegetarian|hard|cheese hard|cheese mascarpone provolone gouda brie burrata custard ice|cream tzatziki buttermilk condensed|milk evaporated|milk milk|powder"
  )
    .split(" ")
    .map((k): [string, Tag[]] => [k.replace(/\|/g, " "), [d]]),
  ["parmesan", [d, "rennet"]],
  ["pecorino", [d, "rennet"]],
  ["gruyere", [d, "rennet"]],
  ["ranch", [d, e, mu]],
  ["dairy-free cheese", [s, tn]],
  ["vegan cheese", [s, tn]],
  ["plant milk", [s, tn, g]],
  ["plant yogurt", [s, tn]],
  ["dairy-free yogurt", [s, tn]],
  ["chocolate", [d, s, tn]],
  ["dark chocolate", [d, s, tn]],
  ["chocolate chip", [d, s, tn]],
  // ---- eggs ----
  ["egg", [e]],
  ["egg white", [e]],
  ["egg yolk", [e]],
  ["mayo", [e, mu]],
  ["mayonnaise", [e, mu]],
  ["aioli", [e, mu]],
  // ---- soy ----
  ["tofu", [s]],
  ["tempeh", [s, g]],
  ["edamame", [s]],
  ["shelled edamame", [s]],
  ["soy", [s]],
  ["soy milk", [s]],
  ["soy yogurt", [s]],
  ["soy sauce", [s, g]],
  ["tamari", [s, g]],
  ["miso", [s, g]],
  ["soy cream", [s]],
  ["soya", [s]],
  ["teriyaki", [s, g, se, al]],
  ["teriyaki sauce", [s, g, se, al]],
  ["hoisin", [s, g, se]],
  ["hoisin sauce", [s, g, se]],
  // ---- nuts, peanuts, sesame ----
  ..."almond walnut cashew pecan pistachio hazelnut macadamia brazil|nut pine|nut chestnut almond|milk almond|butter almond|flour cashew|butter cashew|milk hazelnut|milk marzipan praline nutella"
    .split(" ")
    .map((k): [string, Tag[]] => [k.replace(/\|/g, " "), [tn]]),
  ["nut", [tn, pn]],
  ["mixed nut", [tn, pn]],
  ["nut butter", [tn, pn]],
  ["trail mix", [tn, pn]],
  ["peanut", [pn]],
  ["peanut butter", [pn]],
  ["satay", [pn, s]],
  ["pesto", [tn, d, "rennet"]],
  ["sesame", [se]],
  ["sesame seed", [se]],
  ["sesame oil", [se]],
  ["tahini", [se]],
  ["hummus", [se]],
  ["halva", [se]],
  ["za'atar", [se]],
  ["dukkah", [se, tn]],
  // ---- mustard and mixes ----
  ["mustard", [mu]],
  ["dijon", [mu, al]],
  ["dijon mustard", [mu, al]],
  ["wholegrain mustard", [mu]],
  ["mustard seed", [mu]],
  ["mustard powder", [mu]],
  ["curry powder", [mu]],
  ["curry paste", [mu, f, sh, s]],
  ["garam masala", [mu]],
  ["ras el hanout", [mu]],
  ["taco seasoning", [g, mu, d]],
  ["fajita seasoning", [g, mu, d]],
  ["chili seasoning", [g, mu]],
  ["seasoning", SPICE_MIX],
  ["spice mix", SPICE_MIX],
  ["spice blend", SPICE_MIX],
  ["shawarma spice", SPICE_MIX],
  ["cajun seasoning", SPICE_MIX],
  ["jerk seasoning", SPICE_MIX],
  ["five spice", SPICE_MIX],
  ["stock cube", [g, s, mu, d]],
  ["bouillon", [g, s, mu, d]],
  ["gravy", [g, s, mu, d]],
  ["broth", [g, s]],
  ["stock", [g, s]],
  ["beef broth", [g, s, mt]],
  ["chicken broth", [g, s, mt]],
  ["vegetable broth", [g, s]],
  ["bone broth", [g, s, mt]],
  ["beef stock", [g, s, mt]],
  ["chicken stock", [g, s, mt]],
  ["vegetable stock", [g, s]],
  ["enchilada sauce", [g, s, mu]],
  ["bbq sauce", [g, s, mu, f]],
  ["barbecue sauce", [g, s, mu, f]],
  ["ketchup", [mu]],
  ["worcestershire", [f, g]],
  ["worcestershire sauce", [f, g]],
  ["fish sauce", [f]],
  ["oyster sauce", [sh, g, s]],
  ["kimchi", [f, sh]],
  ["sriracha", []],
  ["harissa", []],
  // ---- fish and shellfish ----
  ..."salmon smoked|salmon tuna tuna|steak cod haddock trout mackerel sea|bass tilapia sardine anchovy halibut white|fish fish herring pollock snapper bream sole"
    .split(" ")
    .map((k): [string, Tag[]] => [k.replace(/\|/g, " "), [f]]),
  ..."catfish swordfish eel shark monkfish"
    .split(" ")
    .map((k): [string, Tag[]] => [k, [f, "badfish"]]),
  ..."shrimp prawn crab lobster scallop mussel clam squid calamari oyster octopus crayfish langoustine"
    .split(" ")
    .map((k): [string, Tag[]] => [k.replace(/\|/g, " "), [sh]]),
  // ---- meat ----
  ...(
    "chicken chicken|breast chicken|thigh chicken|leg chicken|drumstick chicken|wing turkey turkey|breast roast|turkey|breast ground|turkey beef ground|beef beef|chuck beef|round stewing|beef steak sirloin sirloin|steak " +
    "sirloin|roast lamb lamb|leg lamb|leg|steak lamb|loin|chop lamb|shoulder ground|lamb kofta veal duck venison bison mince meatball burger|patty brisket rump ribeye flank|steak thigh cutlet"
  )
    .split(" ")
    .map((k): [string, Tag[]] => [k.replace(/\|/g, " "), [mt]]),
  ["meat", [mt]],
  ["beef jerky", [mt, g, s]],
  ["jerky", [mt, g, s]],
  ["sausage", SAUSAGE],
  ["turkey sausage", SAUSAGE],
  ["chicken sausage", SAUSAGE],
  ["beef sausage", SAUSAGE],
  ["hot dog", SAUSAGE],
  ["deli meat", [mt, pk, g, d, s]],
  ..."pork bacon ham prosciutto chorizo pancetta salami pepperoni lard pork|chop pork|loin pork|tenderloin pulled|pork gammon"
    .split(" ")
    .map((k): [string, Tag[]] => [k.replace(/\|/g, " "), [mt, pk]]),
  ["turkey bacon", [mt]],
  ["gelatin", [pk, mt]],
  ["gelatine", [pk, mt]],
  ["marshmallow", [pk, mt]],
  // ---- protein powders ----
  ["whey protein", [d, s]],
  ["casein", [d, s]],
  ["protein powder", [d, s, e, g, tn, pn]],
  ["protein", [d, s, e, g, tn, pn]],
  ["pea protein", []],
  ["unflavored pea protein", []],
  ["vegan pea protein", []],
  ["vanilla pea protein", [s]],
  ["chocolate pea protein", [s]],
  // ---- alcohol ----
  ..."wine red|wine white|wine beer sherry mirin rum brandy vodka bourbon whiskey marsala sake liqueur cider champagne prosecco port vermouth"
    .split(" ")
    .map((k): [string, Tag[]] => [k.replace(/\|/g, " "), [al]]),
];

const singular = (w: string): string => {
  if (
    w.length <= 3 ||
    /(ss|us|is)$/.test(w) ||
    w === "hummus" ||
    w === "couscous" ||
    w === "asparagus" ||
    w === "molasses" ||
    w === "swiss"
  )
    return w;
  if (w === "leaves") return "leaf";
  if (/ies$/.test(w)) return `${w.slice(0, -3)}y`;
  if (/(oes)$/.test(w)) return w.slice(0, -2);
  if (/(ches|shes|xes|sses)$/.test(w)) return w.slice(0, -2);
  if (/s$/.test(w)) return w.slice(0, -1);
  return w;
};
const norm = (phrase: string) => phrase.split(" ").filter(Boolean).map(singular).join(" ");

const FOODS = new Map<string, Tag[]>(RAW.map(([k, v]) => [norm(k), v]));
const MAX_WORDS = Math.max(...[...FOODS.keys()].map((k) => k.split(" ").length));

/** Words that describe an amount, a cut or a way of preparing, never a food. */
const FILLER = new Set(
  (
    "a an the of to for in on at by as with plus about each per your you it its is are be if into from up out off over under until then than that this these those so very just only also some few more extra any all both half whole " +
    "g kg ml l litre liter tbsp tsp cup oz lb pint scoop slice can tin clove handful pinch sprig ball fillet piece stick bunch head jar sheet stalk rasher strip square wedge dash drop cm inch packet pack block bag tub pot serving thumb ear rib glass spoon " +
    "small medium large big little thick thin long short fresh freshly dried dry ground chopped finely roughly thinly sliced diced cubed grated minced crushed halved quartered torn toasted cooked uncooked raw frozen canned tinned drained rinsed peeled " +
    "shredded crumbled mashed melted cut chunk chunked floret ripe lean boneless skinless bonein bone skin removed trimmed optional plain unsweetened unsalted salted mixed leaf zest juice juiced squeeze squeezed wedge fry rings ribbon cube round baton " +
    "beaten boiled hard soft warm warmed cold hot room temperature bite sized size pitted stoned deseeded seeded smashed softened low sodium reduced fat fullfat lowfat nonfat partskim light firm silken extra smoked roasted grilled steamed leftover " +
    "ready made store bought added natural pure organic good quality loosely packed heaped level scant generous lightly well red green yellow white black brown purple orange sweet baby jumbo wild taste serve served serving garnish side top topping " +
    "spiralized riced pressed thawed cooled wilted massaged blended blanched butterflied scooped stirred layered day tomorrow lunch dinner breakfast uncured sugar sugarfree unflavored unflavoured crusty shortgrain longgrain basmati jasmine dry like " +
    "drizzle pan needed desired favorite favourite choice other rest remaining total divided separated use using see note above below fine coarse flaky kosher sea " +
    "link cob lean ground extra virgin toasted unsalted roasted shelled hulled whole grain wholegrain free range cage grass fed skin-on bone-in"
  ).split(" "),
);

const FREE_WORDS: Record<string, Tag[]> = {
  // Known wording that clears nothing: coconut-free is simply not coconut.
  coconut: [],
  gluten: [g],
  wheat: [],
  dairy: [d],
  lactose: [],
  milk: [d],
  egg: [e],
  soy: [s],
  soya: [s],
  nut: [tn, pn],
  peanut: [pn],
  sesame: [se],
  tahini: [se],
  mustard: [mu],
  pork: [pk],
  alcohol: [al],
  fish: [f],
  shellfish: [sh],
  sugar: [],
  fat: [],
  salt: [],
  grain: [g],
  meat: [],
  caffeine: [],
  nitrate: [],
};

const NUMBERISH = /[\d½¼¾⅓⅔⅛⅜⅝⅞]+(?:[.,/]\d+)?%?/g;

function clean(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’`]/g, "'")
    .replace(/'s\b/g, "")
    .replace(/\b(full|low|non|part|short|long)-(fat|skim|grain)\b/g, "$1$2")
    .replace(/\bsugar-free\b/g, "sugarfree")
    .replace(/\bbone-in\b/g, "bonein")
    .replace(/\bskin-on\b/g, " ")
    .replace(/\b(\d+)%/g, " ");
}

export type IngredientFood = { name: string; tags: Tag[] };
type Found = { tags: Set<Tag>; unknown: string[]; phrases: string[]; foods: IngredientFood[] };

/** Longest known food at each position; words that are neither a food nor filler are reported. */
function matchFoods(words: string[]): { foods: string[]; unknown: string[] } {
  const foods: string[] = [];
  const unknown: string[] = [];
  for (let i = 0; i < words.length; ) {
    let hit = 0;
    for (let n = Math.min(MAX_WORDS, words.length - i); n >= 1; n--) {
      const key = words.slice(i, i + n).join(" ");
      if (FOODS.has(key)) {
        foods.push(key);
        hit = n;
        break;
      }
    }
    if (hit) {
      i += hit;
      continue;
    }
    const w = words[i]!;
    if (!FILLER.has(w)) unknown.push(w);
    i += 1;
  }
  return { foods, unknown };
}

const wordsOf = (segment: string) =>
  segment
    .replace(NUMBERISH, " ")
    .replace(/[^a-z' -]/g, " ")
    .replace(/-/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .map(singular);

/** One ingredient line -> the tags of every food on it. */
export function readIngredientLine(line: string): Found {
  const out: Found = { tags: new Set(), unknown: [], phrases: [], foods: [] };
  let text = clean(line);
  // "(gluten-free)" and "(mustard-free)" belong to the food before them.
  text = text.replace(/\(([^)]*\b[a-z]+-free\b[^)]*)\)/g, " $1 ");
  // "gluten-free, egg-free bread" is one food.
  text = text.replace(/(\b[a-z]+-free\b)\s*,\s*(?=[a-z]+-free\b)/g, "$1 ");
  // Every other bracket is an alternative or a note: its foods count as well.
  text = text.replace(/[()]/g, ",");
  for (const rawSegment of text.split(/,|;|\/|\band\b|\bor\b|\bwith\b|\bplus\b|&|\+/)) {
    // "tzatziki: yogurt" names a homemade mix; what follows the colon is what is in it.
    const colon = rawSegment.lastIndexOf(":");
    const segment = colon >= 0 ? rawSegment.slice(colon + 1) : rawSegment;
    // The mix's own name ("the ranch", "the taco seasoning" in the steps) is this homemade one.
    if (colon >= 0)
      out.phrases.push(
        ...matchFoods(wordsOf(rawSegment.slice(0, colon).replace(/\b[a-z]+-free\b/g, " "))).foods,
      );
    const free = new Set<Tag>();
    let unknownFree = false;
    const body = segment.replace(/\b([a-z]+)-free\b/g, (_m, w: string) => {
      const cleared = FREE_WORDS[w];
      if (cleared) for (const t of cleared) free.add(t);
      else unknownFree = true;
      return " ";
    });
    // "1 tsp for the mash", "for the white sauce": what it is used for, not another ingredient.
    const words = wordsOf(body.replace(/\bfor (?:the|a|an) [a-z' -]+/g, " "));
    if (!words.length) continue;
    const { foods, unknown } = matchFoods(words);
    if (unknownFree) out.unknown.push(segment.trim());
    for (const u of unknown) out.unknown.push(u);
    for (const food of foods) {
      out.phrases.push(food);
      const tags = (FOODS.get(food) ?? []).filter((t) => !free.has(t));
      out.foods.push({ name: food, tags });
      for (const t of tags) out.tags.add(t);
    }
  }
  return out;
}

/**
 * In running text these are usually the dish being made ("flip the pancakes", "oil the muffin tin") or a verb
 * ("wrap in lettuce", "roll the tortillas", "toast the seeds"), so they only count there when they are clearly
 * a bought food ("a slice of toast", "in a wrap").
 */
const DISH_WORDS = new Set([
  "pancake",
  "muffin",
  "crust",
  "cookie",
  "biscuit",
  "pastry",
  "meatball",
  "mince",
  "protein",
  "burger patty",
  "wrap",
  "roll",
  "toast",
  "stock",
  "seasoning",
  "meat",
]);
const BOUGHT =
  /\b(?:slice of|slices of|piece of|on|with|in a|in the|a|the|your|each|per) (toast|wraps?|rolls?)\b/g;

/** A general word in the steps ("the pasta", "the cheese") is the specific one on the ingredient list. */
const FAMILIES: Record<string, RegExp> = {
  pasta: /\b(pasta|spaghetti|penne|fusilli|macaroni|orzo|lasagna (noodle|sheet)|pasta shell)\b/,
  noodle: /\bnoodle\b/,
  cheese:
    /\b(cheese|cheddar|feta|mozzarella|parmesan|pecorino|gruyere|halloumi|paneer|ricotta|cotija|swiss|provolone|gouda|brie|burrata|mascarpone)\b/,
  "hard cheese": /\b(hard cheese|parmesan|pecorino|gruyere|cheddar)\b/,
  bread: /\b(bread|bagel|bun|roll|baguette|sourdough|toast)\b/,
  bun: /\b(bun|roll)\b/,
  tortilla: /\b(tortilla|wrap)\b/,
  fish: /\b(salmon|tuna|cod|haddock|trout|mackerel|sea bass|tilapia|sardine|anchovy|halibut|white fish|fish|herring|pollock|snapper|bream|sole)\b/,
  "white fish": /\b(cod|haddock|sea bass|tilapia|halibut|pollock|sole|white fish)\b/,
  broth: /\b(broth|stock)\b/,
  yogurt: /\byogurt\b/,
  milk: /\bmilk\b/,
  cream: /\bcream\b/,
  sausage: /\bsausage\b/,
};

const NEGATION =
  /\b(?:no|without|instead of|never|not|skip|skipping|leave out|leaving out|omit|rather than|in place of|replaces|replace|free from|free of)\b[^,.;:()]*?(?=,|\.|;|:|\(|\)|\band\b|\bor\b|$)/g;

/**
 * Free text (steps and notes): foods named there that the ingredient list does not have.
 * `listed` holds the ingredient list's own foods; a mention that is part of one of them ("the yogurt"
 * for "coconut yogurt") is that ingredient, already read with its own wording.
 */
export function readFreeText(text: string, listed: readonly string[]): Set<Tag> {
  const tags = new Set<Tag>();
  let t = clean(text);
  t = t.replace(/\((?:no|without)\b[^)]*\)/g, " ");
  t = t.replace(NEGATION, " ");
  // "a slice of toast" is bread; "in a wrap" is a wrap. Everything else spelled like that is a verb.
  t = t.replace(BOUGHT, (_m, w: string) =>
    w === "toast" ? " bread " : w.startsWith("wrap") ? " tortilla " : " bun ",
  );
  const listedWords = new Set(listed.flatMap((p) => p.split(" ")));
  const covered = (food: string) => {
    if (
      listed.includes(food) ||
      food.split(" ").every((w) => listedWords.has(w)) ||
      listed.some((p) => ` ${p} `.includes(` ${food} `))
    )
      return true;
    const family = FAMILIES[food];
    return !!family && listed.some((p) => family.test(p));
  };
  // "gluten-free, soy-free turkey jerky" is one food here too.
  t = t.replace(/(\b[a-z]+-free\b)\s*,\s*(?=[a-z]+-free\b)/g, "$1 ");
  for (const clause of t.split(/[.,;:()!?]|\band\b|\bor\b/)) {
    const free = new Set<Tag>();
    const body = clause.replace(/\b([a-z]+)-free\b/g, (_m, w: string) => {
      for (const cleared of FREE_WORDS[w] ?? []) free.add(cleared);
      return " ";
    });
    for (const food of matchFoods(wordsOf(body)).foods) {
      const carried = FOODS.get(food) ?? [];
      if (!carried.length || DISH_WORDS.has(food) || covered(food)) continue;
      for (const tag of carried) if (!free.has(tag)) tags.add(tag);
    }
  }
  return tags;
}

export type RecipeText = {
  name: string;
  ingredients: readonly string[];
  steps: readonly string[];
  notes: readonly { label: string | null; text: string }[];
};

export type RecipeLabels = {
  /** The saved values (exact ALLERGIES / RESTRICTIONS strings) this recipe is NOT cleared for. */
  contains: string[];
  /** Ingredient words nobody taught this file. Any entry means the recipe is cleared for nothing. */
  unknown: string[];
  vegetarian: boolean;
  vegan: boolean;
  tags: Tag[];
};

const TAG_TO_VALUE: [Tag, string][] = [
  ["shellfish", "Shellfish"],
  ["fish", "Fish"],
  ["gluten", "Gluten"],
  ["dairy", "Dairy"],
  ["treenut", "Tree nuts"],
  ["peanut", "Peanuts"],
  ["soy", "Soy"],
  ["egg", "Eggs"],
  ["sesame", "Sesame"],
  ["mustard", "Mustard"],
  ["pork", "No pork"],
  ["alcohol", "No alcohol"],
];
const SWAP_WORDS: Record<string, Tag> = {
  dairy: d,
  egg: e,
  fish: f,
  soy: s,
  shellfish: sh,
  gluten: g,
  nut: tn,
  peanut: pn,
  sesame: se,
  mustard: mu,
};

function tagsToValues(tags: Set<Tag>): string[] {
  const out = new Set<string>();
  for (const [tag, value] of TAG_TO_VALUE) if (tags.has(tag)) out.add(value);
  // Halal: no pork (gelatin counts) and no alcohol. Meat itself is fine: the member buys it certified.
  if (tags.has("pork") || tags.has("alcohol")) out.add("Halal");
  // Kosher: no pork or shellfish, no fish without fins and scales, no alcohol we can't vouch for, never meat with dairy.
  if (
    tags.has("pork") ||
    tags.has("shellfish") ||
    tags.has("badfish") ||
    tags.has("alcohol") ||
    (tags.has("meat") && tags.has("dairy"))
  )
    out.add("Kosher");
  return AVOID_VALUES.filter((v) => out.has(v));
}

/**
 * Coconut in any form (milk, yogurt, cream, flakes, oil, aminos, sugar...) counts as a tree nut,
 * to be cautious for members who avoid Tree nuts. "Coconut-free" and "(no coconut)" are not coconut.
 */
export function hasCoconut(text: string): boolean {
  return /coconut/i.test(
    text.replace(/coconut[- ]free/gi, "").replace(/\((?:no|without) [^)]*\)/gi, ""),
  );
}

/** Labels for one recipe. Pass every plan's version of it: any version that contains something counts. */
export function recipeLabels(versions: readonly RecipeText[]): RecipeLabels {
  const tags = new Set<Tag>();
  const unknown = new Set<string>();
  for (const r of versions) {
    const listed: string[] = [];
    const own = new Set<Tag>();
    for (const line of r.ingredients) {
      const found = readIngredientLine(line);
      for (const t of found.tags) own.add(t);
      for (const u of found.unknown) unknown.add(u);
      listed.push(...found.phrases);
      if (hasCoconut(line)) own.add(tn);
    }
    for (const step of r.steps) {
      for (const t of readFreeText(step, listed)) own.add(t);
      if (hasCoconut(step)) own.add(tn);
    }
    for (const note of r.notes) {
      const label = (note.label ?? "").toLowerCase();
      if (label.startsWith("label check")) continue;
      // "Have the turkey sausage skillet instead" sends the member to another recipe, which has its own labels.
      if (
        /^\s*(?:have|make|swap in|choose|pick) (?:the|a|an) [^.]* instead\.?\s*(?:\(see [^)]*\)\.?)?\s*$/i.test(
          note.text,
        )
      )
        continue;
      const swap = label.match(/^swap for (.+)$/);
      if (swap) {
        const named = Object.entries(SWAP_WORDS)
          .filter(([w]) => new RegExp(`\\b${w}`).test(swap[1]!))
          .map(([, t]) => t);
        // Written for members who avoid these. They never see a recipe that already contains one of them.
        if (named.length && named.every((t) => own.has(t))) continue;
      }
      for (const t of readFreeText(note.text, listed)) own.add(t);
      if (hasCoconut(note.text)) own.add(tn);
    }
    for (const t of own) tags.add(t);
  }
  const unknownList = [...unknown].sort();
  const meatless = !(
    tags.has("meat") ||
    tags.has("fish") ||
    tags.has("shellfish") ||
    tags.has("pork") ||
    tags.has("rennet")
  );
  const sure = unknownList.length === 0;
  return {
    contains: sure ? tagsToValues(tags) : [...AVOID_VALUES],
    unknown: unknownList,
    vegetarian: sure && meatless,
    vegan: sure && meatless && !tags.has("dairy") && !tags.has("egg") && !tags.has("honey"),
    tags: [...tags].sort(),
  };
}

/** True when a member who avoids `avoid` may be shown the recipe. */
export function clearedFor(
  labels: Pick<RecipeLabels, "contains">,
  avoid: readonly string[],
): boolean {
  return avoid.every((a) => !labels.contains.includes(a) && AVOID_VALUES.includes(a));
}
