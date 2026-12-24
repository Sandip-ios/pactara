import { describe, expect, it } from "vitest";
import {
  clampServings, creatorNumbers, farFromCreator, importFoodAmount, importFoodSections, importForViewer, importServings, importSummaryLine, importTotals,
  isFullDay, isMealIdeas, largestContributors, lookupNeeds, lookupQueries, mealsToSave, meetsLookupNeeds, pickLookupFood, savedFromInstagram,
  scaleAmount, scaleImportFood, scaleImportResult, servingsLine, shapeImportResult, type ImportFood, type ImportResult,
} from "../instagram-import";
import type { Food } from "../meals";

const n = (calories: number, protein: number, carbs = 0, fat = 0) => ({ calories, protein, carbs, fat });
/** The meal prep reel from the bug report, as the model returns it (whole batch, 5 servings). */
const batchRaw = {
  kind: "meal", title: "Honey BBQ chicken & potatoes", complete: true, missing: "", sectionKind: "recipe", servings: 5, servingsSource: "stated",
  creatorPerServing: { calories: 580, protein: 55 },
  foods: [
    { name: "Raw chicken breast", lookup: "chicken breast raw", amount: 1000, unit: "g", grams: 1000, section: "Chicken" },
    { name: "Sugar free BBQ sauce", lookup: "barbecue sauce sugar free", amount: 0.5, unit: "cup", grams: 120, section: "Chicken" },
    { name: "Honey", lookup: "honey", amount: 2, unit: "tbsp", grams: 42, section: "Chicken" },
    { name: "Raw potatoes", lookup: "potatoes raw", amount: 1000, unit: "g", grams: 1000, section: "Potatoes" },
    { name: "Garlic powder", lookup: "garlic powder", amount: 1, unit: "tsp", grams: 3, section: "Potatoes" },
    { name: "Olive oil", lookup: "olive oil", amount: 1, unit: "tbsp", grams: 14, section: "Potatoes" },
  ],
  mealIdeas: [],
};
const numbers = [n(1200, 225), n(40, 0, 10), n(128, 0, 34), n(770, 20, 175, 1), n(10, 0.5, 2), n(119, 0, 0, 13.5)];
const batch = (): ImportResult => {
  const r = shapeImportResult(batchRaw);
  return { ...r, foods: r.foods.map((f, i) => ({ ...f, nutrition: numbers[i] ?? f.nutrition })) };
};
const fullDayRaw = {
  kind: "meal", title: "Lean day", sectionKind: "day", servings: 4, servingsSource: "stated", creatorPerServing: { calories: 500, protein: 40 },
  foods: [{ name: "Oats", amount: 80, unit: "g", grams: 80, section: "Breakfast" }, { name: "Chicken", amount: 200, unit: "g", grams: 200, section: "Lunch" }],
  mealIdeas: [],
};
const ideasRaw = {
  kind: "meal", title: "Food rotation", servings: 3, servingsSource: "estimated", creatorPerServing: { calories: 500, protein: null },
  foods: [],
  mealIdeas: [
    { title: "Steak & veggies", emoji: "🥩", foods: [{ name: "Sirloin steak", amount: 200, unit: "g", grams: 200, estimated: true }] },
    { title: "Salmon tacos", emoji: "🌮", foods: [{ name: "Salmon", amount: 150, unit: "g", grams: 150, estimated: false }] },
  ],
};

describe("servings of a batch recipe", () => {
  it("keeps the whole-batch amounts in the result and knows how many servings they make", () => {
    const r = batch();
    expect(r.servings).toBe(5);
    expect(r.servingsSource).toBe("stated");
    expect(importServings(r)).toBe(5);
    expect(r.foods[0]).toMatchObject({ amount: 1000, unit: "g" });
    expect(importTotals(r.foods).calories).toBe(2267);
  });

  it("scales amounts, weights, tiles and section calories by chosen / servings", () => {
    const one = scaleImportResult(batch(), 1);
    expect(one.foods.map((f) => importFoodAmount(f))).toEqual(["200 g", "¼ cup", "1¼ tsp", "200 g", "¼ tsp", "½ tsp"]);
    expect(one.foods[0]).toMatchObject({ grams: 200, nutrition: { calories: 240, protein: 45 } });
    expect(importTotals(one.foods)).toMatchObject({ calories: 453, protein: 49 });
    expect(importFoodSections(one.foods).map((g) => [g.section, g.calories])).toEqual([["Chicken", 274], ["Potatoes", 180]]);
    const two = scaleImportResult(batch(), 2);
    expect(importFoodAmount(two.foods[0]!)).toBe("400 g");
    expect(importTotals(two.foods).calories).toBe(907);
    // All of it is the batch itself, untouched.
    expect(scaleImportResult(batch(), 5).foods).toEqual(batch().foods);
  });

  it("rounds spoons to the nearest ¼ (never under ¼ tsp) and grams and ml to whole numbers", () => {
    expect(scaleAmount(1000, "g", 1 / 3)).toEqual({ amount: 333, unit: "g" });
    expect(scaleAmount(250, "ml", 1 / 4)).toEqual({ amount: 63, unit: "ml" });
    expect(scaleAmount(3, "tbsp", 1 / 4)).toEqual({ amount: 0.75, unit: "tbsp" });
    expect(scaleAmount(2, "tsp", 1 / 5)).toEqual({ amount: 0.5, unit: "tsp" });
    expect(scaleAmount(1, "tsp", 1 / 8)).toEqual({ amount: 0.25, unit: "tsp" });
    expect(scaleAmount(0.5, "tsp", 1 / 10)).toEqual({ amount: 0.25, unit: "tsp" });
    // Under half a tablespoon reads better in teaspoons.
    expect(scaleAmount(1, "tbsp", 1 / 5)).toEqual({ amount: 0.5, unit: "tsp" });
    expect(scaleAmount(2, "cup", 3 / 4)).toEqual({ amount: 1.5, unit: "cup" });
    expect(scaleAmount(3, "g", 1 / 10)).toEqual({ amount: 1, unit: "g" });
    const f: ImportFood = { name: "Stock", amount: 500, unit: "ml", grams: 500, nutrition: n(50, 5) };
    expect(scaleImportFood(f, 1, 3)).toMatchObject({ amount: 167, unit: "ml", grams: 166.7, nutrition: { calories: 16.7, protein: 1.7 } });
  });

  it("lets the stepper go from 1 to what the recipe makes, starting at 1", () => {
    expect(clampServings(1, 5)).toBe(1);
    expect(clampServings(0, 5)).toBe(1);
    expect(clampServings(-3, 5)).toBe(1);
    expect(clampServings(5, 5)).toBe(5);
    expect(clampServings(6, 5)).toBe(5);
    expect(clampServings(undefined, 5)).toBe(1);
    expect(clampServings(3, 1)).toBe(1);
    // A count outside the range saves the nearest end, never more than the batch.
    expect(importTotals(scaleImportResult(batch(), 9).foods).calories).toBe(2267);
    expect(importTotals(scaleImportResult(batch(), 0).foods).calories).toBe(453);
  });

  it("says 'about' only when the number of servings was estimated", () => {
    expect(servingsLine(batch())).toBe("Recipe makes 5");
    expect(servingsLine(shapeImportResult({ ...batchRaw, servingsSource: "estimated" }))).toBe("Recipe makes about 5");
    // A number without a source was not stated.
    expect(servingsLine(shapeImportResult({ ...batchRaw, servingsSource: "" }))).toBe("Recipe makes about 5");
  });

  it("names the count on the Save button above 1 and saves the scaled foods under the reel's title", () => {
    expect(savedFromInstagram("meal", 1, 1).button).toBe("Save meal");
    expect(savedFromInstagram("meal", 1, 2).button).toBe("Save meal · 2 servings");
    const saved = mealsToSave(scaleImportResult(batch(), 2));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ idea: null, name: "Honey BBQ chicken & potatoes" });
    expect(importTotals(saved[0]!.foods)).toMatchObject({ calories: 907, protein: 98 });
  });

  it("treats a single plated meal as before: no servings, nothing scaled", () => {
    for (const servings of [undefined, 0, 1, 500]) {
      const r = shapeImportResult({ kind: "meal", title: "Protein oats", servings, servingsSource: "stated", foods: [{ name: "Oats", amount: 80, unit: "g", grams: 80, section: "" }], mealIdeas: [] });
      expect(r.servings).toBeUndefined();
      expect(r.servingsSource).toBeUndefined();
      expect(importServings(r)).toBe(1);
      expect(scaleImportResult(r, 3)).toBe(r);
    }
  });
});

describe("the creator's stated numbers", () => {
  it("shows only the parts the creator stated", () => {
    expect(creatorNumbers(batch())).toBe("580 cal · 55 g protein");
    expect(creatorNumbers(shapeImportResult({ ...batchRaw, creatorPerServing: { calories: 580, protein: null } }))).toBe("580 cal");
    expect(creatorNumbers(shapeImportResult({ ...batchRaw, creatorPerServing: { calories: null, protein: 55 } }))).toBe("55 g protein");
    expect(creatorNumbers(shapeImportResult({ ...batchRaw, creatorPerServing: { calories: 1250, protein: 0 } }))).toBe("1,250 cal");
  });

  it("shows nothing when nothing was stated, and never under 18", () => {
    const none = shapeImportResult({ ...batchRaw, creatorPerServing: { calories: null, protein: null } });
    expect(none.creatorPerServing).toBeUndefined();
    expect(creatorNumbers(none)).toBeNull();
    expect(creatorNumbers(shapeImportResult({ ...batchRaw, creatorPerServing: undefined }))).toBeNull();
    expect(creatorNumbers(importForViewer(batch(), true))).toBeNull();
    expect(creatorNumbers(importForViewer(batch(), false))).toBe("580 cal · 55 g protein");
  });

  it("never becomes our numbers", () => {
    const one = scaleImportResult(batch(), 1);
    expect(importTotals(one.foods).calories).toBe(453);
    expect(one.creatorPerServing).toEqual({ calories: 580, protein: 55 });
  });
});

describe("sections for a recipe made of separate parts", () => {
  it("keeps the parts as sections without turning the recipe into a full day", () => {
    const r = batch();
    expect(r.recipeParts).toBe(true);
    expect(importFoodSections(r.foods).map((g) => g.section)).toEqual(["Chicken", "Potatoes"]);
    expect(isFullDay(r)).toBe(false);
    expect(importSummaryLine(scaleImportResult(r, 1))).toBe("6 foods · 453 cal · 49 g protein");
  });
});

describe("full-day plans and meal ideas are unaffected", () => {
  it("keeps a full day whole: no servings, no creator line, same totals and wording", () => {
    const r = shapeImportResult(fullDayRaw);
    const before = shapeImportResult({ kind: fullDayRaw.kind, title: fullDayRaw.title, foods: fullDayRaw.foods, mealIdeas: [] });
    expect(r).toEqual(before);
    expect(isFullDay(r)).toBe(true);
    expect(importServings(r)).toBe(1);
    expect(creatorNumbers(r)).toBeNull();
    expect(scaleImportResult(r, 2)).toBe(r);
    expect(mealsToSave(scaleImportResult(r, 3))).toEqual(mealsToSave(before));
    expect(importSummaryLine(r).startsWith("Full day")).toBe(true);
    expect(savedFromInstagram("meal", 1, importServings(r)).button).toBe("Save meal");
  });

  it("keeps meal ideas as they are: every idea saves whole", () => {
    const r = shapeImportResult(ideasRaw);
    const before = shapeImportResult({ kind: ideasRaw.kind, title: ideasRaw.title, foods: [], mealIdeas: ideasRaw.mealIdeas });
    expect(r).toEqual(before);
    expect(isMealIdeas(r)).toBe(true);
    expect(importServings(r)).toBe(1);
    expect(creatorNumbers(r)).toBeNull();
    expect(scaleImportResult(r, 2)).toBe(r);
    expect(mealsToSave(scaleImportResult(r, 2))).toEqual(mealsToSave(before));
    expect(savedFromInstagram("meal", 2).button).toBe("Save 2 meals");
  });
});

describe("state and modifier words in nutrition lookups", () => {
  const food = (id: string, name: string, calories: number | null): Food => ({ id, name, portions: [], nutrition: { calories, protein: 0, carbs: 0, fat: 0 }, yours: false });
  const chicken = [
    food("cooked", "Chicken, broilers or fryers, breast, skinless, boneless, meat only, cooked, roasted", 165),
    food("fried", "Chicken, broilers or fryers, breast, meat only, cooked, fried", 187),
    food("raw", "Chicken, broilers or fryers, breast, skinless, boneless, meat only, raw", 120),
  ];

  it("reads raw, cooked and the modifier words from the name and the lookup term", () => {
    expect(lookupNeeds("Raw chicken breast", "chicken breast")).toEqual({ state: "raw", modifiers: [] });
    expect(lookupNeeds("Chicken", "chicken breast uncooked").state).toBe("raw");
    expect(lookupNeeds("Grilled chicken").state).toBe("cooked");
    expect(lookupNeeds("Chicken breast", "chicken breast")).toEqual({ state: null, modifiers: [] });
    expect(lookupNeeds("Sugar free BBQ sauce").modifiers).toEqual(["sugar free"]);
    expect(lookupNeeds("Zero sugar ketchup").modifiers).toEqual(["sugar free"]);
    expect(lookupNeeds("Light cream cheese").modifiers).toEqual(["light"]);
    expect(lookupNeeds("Reduced fat cheddar").modifiers).toEqual(["reduced fat"]);
    expect(lookupNeeds("Fat free greek yogurt").modifiers).toEqual(["fat free"]);
    expect(lookupNeeds("Low fat cottage cheese").modifiers).toEqual(["low fat"]);
    expect(lookupNeeds("Unsweetened almond milk").modifiers).toEqual(["unsweetened"]);
    expect(lookupNeeds("Light brown sugar").modifiers).toEqual([]);
  });

  it("matches raw to a raw entry and cooked to a cooked one", () => {
    expect(pickLookupFood("chicken breast", chicken)?.id).toBe("cooked");
    expect(pickLookupFood("chicken breast", chicken, lookupNeeds("raw chicken breast"))?.id).toBe("raw");
    expect(pickLookupFood("chicken breast", chicken, lookupNeeds("grilled chicken breast"))?.id).toBe("cooked");
    expect(pickLookupFood("chicken breast", chicken.slice(0, 2), lookupNeeds("raw chicken breast"))).toBeNull();
    expect(pickLookupFood("potatoes", [food("baked", "Potatoes, baked, flesh and skin", 93), food("raw", "Potatoes, flesh and skin, raw", 77)], lookupNeeds("raw potatoes"))?.id).toBe("raw");
    expect(meetsLookupNeeds("Rice, white, long-grain, regular, cooked", lookupNeeds("uncooked rice"))).toBe("no");
    expect(meetsLookupNeeds("Beef, ground, 90% lean, raw, cooked from raw, dry heat", lookupNeeds("raw beef"))).toBe("no");
    // An entry that says neither is taken only when none says it outright, and never by the stricter pass.
    expect(pickLookupFood("honey", [food("honey", "Honey", 304)], lookupNeeds("raw honey"))?.id).toBe("honey");
    expect(pickLookupFood("honey", [food("honey", "Honey", 304)], lookupNeeds("raw honey"), true)).toBeNull();
  });

  it("never falls back to the regular version of a sugar free or lighter food", () => {
    const sauces = [food("regular", "Sauce, barbecue", 172), food("low", "Sauce, barbecue, sugar free", 30)];
    expect(pickLookupFood("barbecue sauce", sauces, lookupNeeds("sugar free BBQ sauce"))?.id).toBe("low");
    expect(pickLookupFood("barbecue sauce", sauces.slice(0, 1), lookupNeeds("sugar free BBQ sauce"))).toBeNull();
    expect(pickLookupFood("cream cheese", [food("regular", "Cheese, cream", 350)], lookupNeeds("light cream cheese"))).toBeNull();
    expect(pickLookupFood("cream cheese", [food("regular", "Cheese, cream", 350), food("light", "Cheese, cream, light", 201)], lookupNeeds("light cream cheese"))?.id).toBe("light");
    expect(pickLookupFood("almond milk", [food("sweet", "Beverages, almond milk, sweetened, vanilla flavor", 38)], lookupNeeds("unsweetened almond milk"))).toBeNull();
    expect(pickLookupFood("greek yogurt", [food("whole", "Yogurt, Greek, plain, whole milk", 97), food("nonfat", "Yogurt, Greek, plain, nonfat", 59)], lookupNeeds("fat free greek yogurt"))?.id).toBe("nonfat");
  });

  it("searches the plain food first for a state, and without the modifier words as a second try", () => {
    expect(lookupQueries("chicken breast", lookupNeeds("chicken breast"))).toEqual(["chicken breast"]);
    expect(lookupQueries("chicken breast", lookupNeeds("raw chicken breast"))).toEqual(["chicken breast", "chicken breast raw"]);
    expect(lookupQueries("white rice uncooked", lookupNeeds("white rice uncooked"))).toEqual(["white rice", "white rice raw"]);
    expect(lookupQueries("chicken breast grilled", lookupNeeds("chicken breast grilled"))).toEqual(["chicken breast", "chicken breast grilled"]);
    expect(lookupQueries("barbecue sauce sugar free", lookupNeeds("barbecue sauce sugar free"))).toEqual(["barbecue sauce sugar free", "barbecue sauce"]);
  });

  it("rechecks the three biggest foods only when ours is more than 25% from the creator's calories", () => {
    const foods = batch().foods;
    // Ours is 453 per serving against 580 stated: 22% away.
    expect(farFromCreator(foods, 5, 580)).toBe(false);
    expect(farFromCreator(foods, 5, 650)).toBe(true);
    expect(farFromCreator(foods, 5, 300)).toBe(true);
    expect(farFromCreator(foods, 5, null)).toBe(false);
    expect(farFromCreator(foods, 5, undefined)).toBe(false);
    expect(largestContributors(foods)).toEqual([0, 3, 2]);
  });
});

describe("which food database entry an import takes", () => {
  const list = (...rows: [string, number][]): Food[] => rows.map(([name, calories]) => ({ id: name, name, portions: [], nutrition: { calories, protein: 0, carbs: 0, fat: 0 }, yours: false }));
  const pick = (query: string, foods: Food[], ...reel: string[]) => pickLookupFood(query, foods, lookupNeeds(...reel))?.name ?? null;
  const salmon = list(["Salmon, fried", 307], ["Salmon, grilled", 259], ["Pink salmon, cooked, dry heat", 153], ["Chinook salmon, cooked, dry heat", 231], ["Salmon, steamed", 237]);
  const shrimp = list(["Shrimp, fried", 218], ["Shrimp, grilled", 110], ["Shrimp, baked or broiled", 129], ["Shrimp, steamed or boiled", 90], ["Shrimp, baked or broiled, coated", 154], ["Shrimp", 146]);
  const sweetPotato = list(["Sweet potato", 115], ["Sweet potato, raw, unprepared", 86], ["Sweet potato, cooked, as ingredient", 82], ["Sweet potato, baked, fat added", 115], ["Sweet potato, cooked, boiled, without skin", 76]);

  it("refuses an entry whose first part is another food", () => {
    const corn = list(["Oil, corn, industrial and retail, all purpose salad or cooking", 900], ["Corn salad · Fresh Deli", 140], ["Street corn salad · Some Brand", 160]);
    expect(pick("corn salad", corn, "Street corn", "corn salad")).toBeNull();
    expect(pick("peanut", list(["Peanut butter, smooth style", 598]), "Peanuts", "peanut")).toBeNull();
    expect(pick("salmon", list(["Fish oil, salmon", 902]), "Salmon", "salmon")).toBeNull();
    expect(pick("rice", list(["Flour, rice, white", 366]), "Rice", "rice")).toBeNull();
  });

  it("takes the fried or coated entry only when the reel asks for it", () => {
    expect(pick("salmon", salmon, "Salmon bites", "salmon cooked")).toBe("Salmon, grilled");
    expect(pick("salmon", salmon, "Wild salmon", "salmon")).toBe("Salmon, grilled");
    expect(pick("salmon", salmon, "Fried salmon", "salmon fried")).toBe("Salmon, fried");
    expect(pick("shrimp", shrimp, "Stir-fried shrimp", "shrimp cooked")).toBe("Shrimp, grilled");
    expect(pick("shrimp", shrimp, "Fried shrimp", "shrimp fried")).toBe("Shrimp, fried");
    expect(pick("shrimp", shrimp.slice(0, 1), "Stir-fried shrimp", "shrimp cooked")).toBeNull();
    expect(pick("shrimp", list(["Shrimp, baked or broiled, coated", 154]), "Shrimp", "shrimp")).toBeNull();
  });

  it("reads what the reel asks for: stir-fried is cooked, not fried", () => {
    expect(lookupNeeds("Stir-fried shrimp", "shrimp cooked")).toEqual({ state: "cooked", modifiers: [] });
    for (const reel of ["Chicken stir fry", "Pan-fried cod", "Air-fried wings", "Pan-seared salmon", "Air fried tofu"]) expect(lookupNeeds(reel).fried).toBeUndefined();
    for (const reel of ["Fried chicken", "Fried egg", "Fried rice", "Breaded cod", "Crispy fried onions", "Chicken nuggets", "Tempura shrimp", "Fish sticks", "Beer battered fish"]) expect(lookupNeeds(reel).fried).toBe(true);
    expect(lookupNeeds("Pan-fried dumplings", "fried dumplings").fried).toBe(true);
    expect(lookupNeeds("Rice with butter").addedFat).toBe(true);
    expect(lookupNeeds("Roasted sweet potato").addedFat).toBeUndefined();
  });

  it("prefers an entry without added fat, and keeps the ranking otherwise", () => {
    expect(pick("sweet potato", sweetPotato, "Roasted sweet potato", "sweet potato cooked")).toBe("Sweet potato, cooked, as ingredient");
    const baked = list(["Sweet potato, baked, fat added", 115], ["Sweet potato, cooked, boiled, without skin", 76]);
    expect(pick("sweet potato", baked, "Roasted sweet potato", "sweet potato cooked")).toBe("Sweet potato, cooked, boiled, without skin");
    expect(pick("sweet potato", baked, "Sweet potato with butter", "sweet potato cooked")).toBe("Sweet potato, baked, fat added");
    expect(pick("sweet potato", baked.slice(0, 1), "Roasted sweet potato", "sweet potato cooked")).toBe("Sweet potato, baked, fat added");
    expect(pick("green beans", list(["Green beans, cooked, with butter or margarine", 60], ["Green beans, cooked, fat not added", 35]), "Green beans", "green beans cooked")).toBe("Green beans, cooked, fat not added");
  });

  it("still matches entries filed under a food group or worded differently", () => {
    const one = (query: string, name: string, ...reel: string[]) => expect(pick(query, list([name, 100]), ...(reel.length ? reel : [query]))).toBe(name);
    one("shrimp", "Crustacean, shrimp, cooked", "Stir-fried shrimp", "shrimp cooked");
    one("sirloin steak", 'Beef, loin, top sirloin cap steak, separable lean and fat, trimmed to 1/8" fat, choice, cooked, grilled');
    one("salmon", "Atlantic salmon, wild, cooked, dry heat", "Salmon bites", "salmon cooked");
    one("parmesan cheese", "Cheese, parmesan, grated");
    one("cream of rice dry", "Cereals, cream of rice, dry");
    one("coffee", "Beverages, coffee, brewed", "Black coffee", "coffee");
    one("olive oil", "Oil, olive, salad or cooking");
    one("olive oil", "Olive oil");
    one("peanut butter", "Peanut butter, smooth style");
    one("light butter", "Butter, light, stick, with salt");
    one("fried egg", "Egg, whole, cooked, fried");
    one("pickle", "Pickle, cucumber, sweet");
    one("cumin", "Spices, cumin seed");
    one("1% milk", "Milk, lowfat, fluid, 1% milkfat");
    one("zucchini", "Squash, summer, zucchini, includes skin, raw");
    one("bacon", "Pork, cured, bacon, cooked, pan-fried", "Bacon", "bacon cooked");
  });
});
