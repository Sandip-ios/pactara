import { describe, expect, it } from "vitest";
import catalog from "../meal-plans/catalog.json";
import { ALLERGIES, RESTRICTIONS } from "../meal-quiz";
import {
  AVOID_VALUES,
  clearedFor,
  readFreeText,
  readIngredientLine,
  recipeLabels,
  type RecipeText,
} from "../explore/recipe-allergens";
import { mealAllowed } from "../explore/explore-meals";

const recipe = (
  ingredients: string[],
  steps: string[] = [],
  notes: RecipeText["notes"] = [],
  name = "Test dish",
): RecipeText => ({ name, ingredients, steps, notes });
const contains = (...args: Parameters<typeof recipe>) => recipeLabels([recipe(...args)]).contains;
const line = (text: string) => [...readIngredientLine(text).tags].sort();

describe("recipe labels: the saved values", () => {
  it("labels exactly the values members can save", () => {
    expect(AVOID_VALUES).toEqual([...ALLERGIES, ...RESTRICTIONS]);
  });
});

describe("recipe labels: compound foods", () => {
  it("soy sauce is soy and gluten; gluten-free tamari is only soy; coconut aminos is neither (but is coconut)", () => {
    expect(contains(["2 tbsp soy sauce"])).toEqual(["Gluten", "Soy"]);
    expect(contains(["2 tbsp gluten-free tamari, 1 tbsp lime juice"])).toEqual(["Soy"]);
    expect(contains(["2 tbsp tamari"])).toEqual(["Gluten", "Soy"]);
    expect(contains(["1 tbsp coconut aminos"])).toEqual(["Tree nuts"]);
  });
  it("pesto has tree nuts and dairy unless the line says nut-free", () => {
    expect(contains(["60 g pesto"])).toEqual(
      ["Dairy", "Tree nuts", "Peanuts"].filter((x) => x !== "Peanuts"),
    );
    expect(contains(["60 g (¼ cup) nut-free pesto (made with sunflower seeds)"])).toEqual([
      "Dairy",
    ]);
  });
  it("granola carries gluten, nuts, peanuts, soy, dairy and sesame until the line clears them", () => {
    expect(contains(["30 g granola"])).toEqual([
      "Gluten",
      "Dairy",
      "Tree nuts",
      "Peanuts",
      "Soy",
      "Sesame",
    ]);
    expect(contains(["30 g (¼ cup) nut-free, gluten-free granola"])).toEqual([
      "Dairy",
      "Soy",
      "Sesame",
    ]);
  });
  it("bread carries gluten, eggs, dairy, soy and sesame; qualifiers on the line clear only what they name", () => {
    expect(contains(["2 slices bread"])).toEqual(["Gluten", "Dairy", "Soy", "Eggs", "Sesame"]);
    expect(contains(["2 slices gluten-free, egg-free bread"])).toEqual(["Dairy", "Soy", "Sesame"]);
    expect(line("1 tsp baking powder (gluten-free), cinnamon")).toEqual([]);
  });
  it("broth carries gluten and soy; sauces, mixes and powders carry their usual allergens", () => {
    expect(contains(["250 ml (1 cup) chicken broth"])).toEqual(["Gluten", "Soy"]);
    expect(contains(["500 ml gluten-free vegetable broth"])).toEqual(["Soy"]);
    expect(contains(["2 tbsp hummus"])).toEqual(["Sesame"]);
    expect(contains(["4 tbsp tahini-free hummus"])).toEqual([]);
    expect(contains(["1 tbsp mayo"])).toEqual(["Eggs", "Mustard"]);
    expect(contains(["1 tbsp guacamole or mustard-free mayo"])).toEqual(["Eggs"]);
    expect(contains(["30 g (1 scoop) whey protein"])).toEqual(["Dairy", "Soy"]);
    expect(contains(["1 scoop protein powder"])).toEqual([
      "Gluten",
      "Dairy",
      "Tree nuts",
      "Peanuts",
      "Soy",
      "Eggs",
    ]);
    expect(contains(["20 g (⅔ scoop) pea protein"])).toEqual([]);
    expect(contains(["30 g cream cheese"])).toEqual(["Dairy"]);
    expect(contains(["1 tsp curry powder"])).toEqual(["Mustard"]);
    expect(contains(["1 tsp curry powder (mustard-free)"])).toEqual([]);
    expect(contains(["1 tbsp fish sauce"])).toEqual(["Fish"]);
    expect(contains(["1 tbsp Worcestershire sauce"])).toEqual(["Fish", "Gluten"]);
  });
  it("does not confuse lookalike words", () => {
    for (const safe of [
      "1 butternut squash",
      "1 head butter lettuce",
      "2 tbsp sunflower seed butter",
      "1 eggplant",
      "1 tbsp red wine vinegar",
      "nutmeg",
      "2 tbsp nutritional yeast",
    ]) {
      expect(contains([safe]), safe).toEqual([]);
    }
    expect(contains(["2 tbsp peanut butter"])).toEqual(["Peanuts"]);
    expect(contains(["250 ml almond milk"])).toEqual(["Tree nuts"]);
    expect(contains(["250 ml oat milk"])).toEqual(["Gluten"]);
  });
});

describe("recipe labels: choices and the unknown", () => {
  it("counts every option of an 'or'", () => {
    expect(contains(["1 tbsp olive oil or butter"])).toEqual(["Dairy"]);
    expect(contains(["200 g chicken or tofu"])).toEqual(["Soy"]);
    expect(contains(["2 tsp ras el hanout (or cumin, cinnamon, paprika, ginger), lemon"])).toEqual([
      "Mustard",
    ]);
  });
  it("an ingredient it does not know counts as containing everything", () => {
    const labels = recipeLabels([recipe(["100 g zorblax, chopped"])]);
    expect(labels.unknown).toEqual(["zorblax"]);
    expect(labels.contains).toEqual([...AVOID_VALUES]);
    expect(labels.vegetarian).toBe(false);
    expect(labels.vegan).toBe(false);
    expect(recipeLabels([recipe(["1 tbsp sauce"])]).contains).toEqual([...AVOID_VALUES]);
    expect(recipeLabels([recipe(["2 slices banana-free bread"])]).contains).toEqual([
      ...AVOID_VALUES,
    ]);
  });
  it("any plan's version that contains something counts", () => {
    expect(
      recipeLabels([recipe(["2 tbsp coconut aminos"]), recipe(["2 tbsp soy sauce"])]).contains,
    ).toEqual(["Gluten", "Tree nuts", "Soy"]);
  });
});

describe("recipe labels: restrictions", () => {
  it("pork and alcohol break Halal, Kosher and their own value", () => {
    expect(contains(["2 rashers bacon"])).toEqual(["Halal", "Kosher", "No pork"]);
    expect(contains(["100 ml white wine"])).toEqual(["Halal", "Kosher", "No alcohol"]);
    expect(contains(["1 tsp vanilla extract"])).toEqual(["Halal", "Kosher", "No alcohol"]);
    expect(contains(["1 tbsp white wine vinegar"])).toEqual([]);
  });
  it("a sausage counts as pork unless the line says pork-free", () => {
    expect(contains(["2 turkey sausages (120 g), sliced"])).toEqual([
      "Gluten",
      "Dairy",
      "Soy",
      "Mustard",
      "Halal",
      "Kosher",
      "No pork",
    ]);
    expect(contains(["100 g (2 links) pork-free turkey sausage"])).toEqual([
      "Gluten",
      "Dairy",
      "Soy",
      "Mustard",
      "Kosher",
    ]);
  });
  it("Kosher: no shellfish, and never meat with dairy", () => {
    expect(contains(["200 g shrimp"])).toEqual(["Shellfish", "Kosher"]);
    expect(contains(["200 g chicken breast", "20 g grated cheddar"])).toEqual(["Dairy", "Kosher"]);
    expect(contains(["200 g salmon", "100 g greek yogurt"])).toEqual(["Fish", "Dairy"]);
    expect(contains(["200 g chicken breast", "1 tbsp olive oil"])).toEqual([]);
  });
});

describe("recipe labels: steps and notes", () => {
  it("counts a food that is only in the steps", () => {
    expect(contains(["2 eggs"], ["Scramble the eggs and serve with a slice of toast."])).toEqual([
      "Gluten",
      "Dairy",
      "Soy",
      "Eggs",
      "Sesame",
    ]);
    expect(
      contains(["200 g chicken breast"], ["Brush with a little butter before serving."]),
    ).toEqual(["Dairy", "Kosher"]);
  });
  it("a general word in the steps is the specific food on the list", () => {
    expect(
      contains(
        ["80 g gluten-free, egg-free spaghetti"],
        ["Cook the pasta and serve with the sauce."],
      ),
    ).toEqual([]);
    expect(contains(["150 g soy-free coconut yogurt"], ["Stir the yogurt."])).toEqual([
      "Tree nuts",
    ]);
    expect(
      contains(
        ["2 corn tortillas"],
        ["Fill and roll the tortillas.", "Wrap in lettuce.", "Oil a 12-cup muffin tin."],
      ),
    ).toEqual([]);
    expect(
      contains(["ranch: sour cream, herbs, garlic"], ["Serve with the ranch on the side."]),
    ).toEqual(["Dairy"]);
  });
  it("words after no, without or instead of do not count, and neither does X-free", () => {
    expect([...readFreeText("Use olive oil instead of butter.", [])]).toEqual([]);
    expect([...readFreeText("Pick a nut-free one, without mustard.", [])]).toEqual([]);
    expect(
      [...readFreeText("Use olive oil instead of butter, and add parmesan.", [])].sort(),
    ).toEqual(["dairy", "rennet"]);
  });
  it("a swap note counts unless the recipe already contains what it is for", () => {
    const dairySwap = [{ label: "Swap for dairy allergy", text: "use soy yogurt." }];
    expect(contains(["150 g greek yogurt"], [], dairySwap)).toEqual(["Dairy"]);
    expect(contains(["150 g coconut yogurt"], [], dairySwap)).toEqual(["Tree nuts", "Soy"]);
    expect(
      contains(
        ["150 g coconut yogurt"],
        [],
        [{ label: "Swap for coconut", text: "use almond milk." }],
      ),
    ).toEqual(["Tree nuts"]);
    expect(
      contains(["2 tbsp olive oil"], [], [{ label: "Tip", text: "great with a spoon of pesto." }]),
    ).toEqual(["Dairy", "Tree nuts"]);
  });
  it("a note that points to a different recipe is not part of this one", () => {
    expect(
      contains(
        ["150 g coconut yogurt"],
        [],
        [{ label: "Swap for coconut", text: "have the turkey sausage skillet instead." }],
      ),
    ).toEqual(["Tree nuts"]);
    expect(
      contains(
        ["150 g coconut yogurt"],
        [],
        [{ label: "Swap for coconut", text: "have olives or beef jerky instead." }],
      ),
    ).toEqual(["Gluten", "Tree nuts", "Soy"]);
  });
  it("a label check never clears anything", () => {
    const note = [
      { label: "Label check", text: "pick a pork-free turkey sausage that's gluten-free." },
    ];
    expect(contains(["2 turkey sausages"], [], note)).toContain("No pork");
    expect(contains(["2 turkey sausages"], [], note)).toContain("Gluten");
  });
});

describe("recipe labels: the whole catalog", () => {
  const versions = new Map<string, RecipeText[]>();
  for (const plan of catalog as { recipes: (RecipeText & { slug: string })[] }[])
    for (const r of plan.recipes) versions.set(r.slug, [...(versions.get(r.slug) ?? []), r]);
  const labels = new Map([...versions].map(([slug, list]) => [slug, recipeLabels(list)] as const));

  it("recognises every ingredient of all 512 recipes", () => {
    expect(labels.size).toBe(512);
    expect(
      [...labels]
        .filter(([, l]) => l.unknown.length)
        .map(([slug, l]) => `${slug}: ${l.unknown.join(", ")}`),
    ).toEqual([]);
  });
  it("clears this many recipes for each value (a change here must be looked at, never waved through)", () => {
    const cleared = Object.fromEntries(
      AVOID_VALUES.map((v) => [
        v,
        [...labels.values()].filter((l) => !l.contains.includes(v)).length,
      ]),
    );
    expect(cleared).toEqual({
      Shellfish: 504,
      Fish: 460,
      // 486 since main names the oat milk in 36 recipes "gluten-free oat milk": 17 of them had no other gluten and are cleared now. Plain "oat milk" still counts as gluten.
      Gluten: 486,
      Dairy: 298,
      // 43 recipes have coconut in some form, which counts as a tree nut.
      "Tree nuts": 469,
      Peanuts: 512,
      Soy: 354,
      Eggs: 436,
      Sesame: 450,
      Mustard: 473,
      Halal: 506,
      Kosher: 409,
      "No pork": 507,
      "No alcohol": 511,
    });
  });
  it("spot checks", () => {
    expect(
      labels.get("tofu-pad-thai-style-rice-noodles-no-peanuts-fish-sauce-or-egg")!.contains,
    ).toEqual(["Soy"]);
    expect(labels.get("grilled-chicken-with-baby-potatoes-and-broccoli")!.contains).toEqual([]);
    expect(labels.get("cottage-cheese-with-pineapple")!.contains).toEqual(["Dairy"]);
    for (const [slug, l] of labels)
      if (/shrimp|prawn/.test(slug)) expect(l.contains, slug).toContain("Shellfish");
    for (const [slug, l] of labels)
      if (/salmon|tuna|cod|haddock|trout/.test(slug)) expect(l.contains, slug).toContain("Fish");
    for (const [slug, l] of labels)
      if (/tofu|tempeh|edamame|soy-milk/.test(slug)) expect(l.contains, slug).toContain("Soy");
  });
});

describe("who may see a meal", () => {
  const dish = { contains: ["Dairy", "Kosher"], foods: ["Beef", "Tomatoes"] };
  it("hides a meal that is not cleared for everything they avoid", () => {
    expect(mealAllowed(dish, [], [])).toBe(true);
    expect(mealAllowed(dish, ["Peanuts"], [])).toBe(true);
    expect(mealAllowed(dish, ["Peanuts", "Dairy"], [])).toBe(false);
    expect(mealAllowed(dish, ["Kosher"], [])).toBe(false);
    expect(mealAllowed({ contains: [], foods: [] }, ["Halal", "Peanuts", "Dairy"], [])).toBe(true);
  });
  it("hides a meal with a food they don't like", () => {
    expect(mealAllowed(dish, [], ["Tomatoes"])).toBe(false);
    expect(mealAllowed(dish, [], ["Mushrooms"])).toBe(true);
  });
  it("a value it has never heard of hides everything (never guess it is safe)", () => {
    expect(clearedFor({ contains: [] }, ["Lupin"])).toBe(false);
    expect(mealAllowed({ contains: [], foods: [] }, ["Lupin"], [])).toBe(false);
    expect(mealAllowed({ contains: [], foods: [] }, [], ["Durian"])).toBe(false);
  });
});

describe("coconut counts as a tree nut", () => {
  const of = (ingredients: string[], notes: { label: string | null; text: string }[] = []) =>
    contains(ingredients, [], notes);
  it("in every form", () => {
    for (const line of [
      "200 ml light coconut milk",
      "150 g soy-free coconut yogurt",
      "2 tbsp coconut cream",
      "1 tbsp coconut oil",
      "20 g unsweetened coconut chips",
      "1 tbsp coconut aminos",
    ])
      expect(of([line]), line).toContain("Tree nuts");
  });
  it("but coconut-free wording is not coconut, and nobody else is affected", () => {
    expect(of(["150 g coconut-free oat yogurt"])).not.toContain("Tree nuts");
    expect(of(["200 ml light coconut milk"])).toEqual(["Tree nuts"]);
    expect(of(["100 g chicken breast", "1 tbsp olive oil"])).toEqual([]);
  });
  it("also when a note tells the member to use it", () => {
    expect(
      of(["100 g chicken breast"], [{ label: "Tip", text: "Stir in a spoon of coconut cream." }]),
    ).toContain("Tree nuts");
  });
});
