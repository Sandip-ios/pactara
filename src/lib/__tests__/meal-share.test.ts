import { beforeEach, describe, expect, it, vi } from "vitest";
import { foodAmount, mealItems, type MealFood, type MealSnapshot } from "../meals";
import { ideaFoodsLine, importFoodAmount, shapeImportResult } from "../instagram-import";
import { importHead, importPreviewLine, importShareUrl, mealHead, mealPreviewLine, mealShareUrl, mealTiles, publicMealContent, sharedMealForViewer, sharePayload, type PublicSharedMeal } from "../meal-share";
import { decideLaunch, isPublicLinkPath, toAppPath } from "../launch-route";
import { clearPendingSharedMeal, getPendingSharedMeal, setPendingSharedMeal } from "../pending-shared-meal";
import { shareLink } from "../share-link";

const food = (over: Partial<MealFood>): MealFood => ({ key: "k", foodId: "own:secret", name: "Rice", amount: 1, unit: "cup", grams: 200, note: "", nutrition: { calories: 646.5, protein: 95.5, carbs: 10, fat: 24 }, ...over });
const snapshot = (foods: MealFood[], over: Partial<MealSnapshot> = {}): MealSnapshot => ({ title: "Bowl", type: null, foods, items: foods.map((f) => ({ name: f.name, amount: `${f.amount} ${f.unit}` })), calories: 1293, protein: 191, carbs: 20, fat: 48, ...over });
const page = (s: MealSnapshot): PublicSharedMeal => ({ code: "Ab3dEf7h", name: "Bowl", ownerFirstName: "José", reel: null, version: "v1", ...publicMealContent(s) });
const metaOf = (head: ReturnType<typeof mealHead>, key: string) => head.meta.find((m) => ("property" in m && m.property === key) || ("name" in m && m.name === key))?.content;

describe("addresses", () => {
  it("uses the workout links' address for both kinds", () => {
    expect(mealShareUrl("Ab3dEf7h")).toBe("https://pactara.lovable.app/meal/Ab3dEf7h");
    expect(importShareUrl("Dg_cYhMx55z")).toBe("https://pactara.lovable.app/i/Dg_cYhMx55z");
  });
  it("opens both signed in and signed out in the app, and nothing malformed", () => {
    for (const href of ["/meal/Ab3dEf7h", "/i/Dg_cYhMx55z", "/i/-abc_"]) {
      expect(isPublicLinkPath(href)).toBe(true);
      expect(toAppPath(`https://pactara.lovable.app${href}`)).toBe(href);
      for (const signedIn of [true, false]) expect(decideLaunch({ native: true, signedIn, loggedInBefore: false, inviteGroupId: null, linkPath: href, signupResume: null, goalGroupId: "g", pactGroupId: null })).toEqual({ to: "link", href });
    }
    for (const href of ["/meal/nope", "/meal/Ab3dEf7h/x", "/i/abc", "/i/a b c d e", "/meals"]) expect(isPublicLinkPath(href)).toBe(false);
  });
  it("says 'my' only about the member's own meal", () => {
    expect(sharePayload("Chicken bowl", "u", true)).toEqual({ title: "Chicken bowl · Pactara", text: "Try my Chicken bowl on Pactara", url: "u" });
    expect(sharePayload("Fat Loss Full Day", "u", false).text).toBe("Try Fat Loss Full Day on Pactara");
  });
});

describe("what a meal link shows", () => {
  it("rounds the totals, leaves out unknown ones and keeps a real 0", () => {
    expect(mealTiles(page(snapshot([food({})])).totals).map((t) => t.value)).toEqual(["1,293", "191 g", "20 g", "48 g"]);
    expect(mealTiles({ calories: null, protein: 12, carbs: 0, fat: null })).toEqual([{ label: "Protein", value: "12 g" }, { label: "Carbs", value: "0 g" }]);
  });
  it("keeps sections in order and lets no stored ids out", () => {
    const shown = page(snapshot([food({ section: "Breakfast" }), food({ name: "Beans", section: "Lunch" })], { mealId: "m1", fromName: "Ana" }));
    expect(shown.sections.map((s) => [s.section, s.items.map((i) => i.name)])).toEqual([["Breakfast", ["Rice"]], ["Lunch", ["Beans"]]]);
    expect(JSON.stringify(shown)).not.toMatch(/secret|m1|Ana|nutrition|portions/);
  });
  it("has no number at all for a member under 18", () => {
    const teen = sharedMealForViewer(page(snapshot([food({ section: "Breakfast" })])), true);
    expect(mealTiles(teen.totals)).toEqual([]);
    expect(teen.sections[0]?.calories).toBeNull();
    expect(mealPreviewLine(teen)).toBe("1 food");
  });
});

describe("link previews", () => {
  it("shows calories and protein, or the number of foods", () => {
    expect(mealPreviewLine(page(snapshot([food({})])))).toBe("1,293 cal · 191 g protein");
    const none = { calories: null, protein: null, carbs: null, fat: null };
    expect(mealPreviewLine(page(snapshot([food({}), food({})], none)))).toBe("2 foods");
  });
  it("words each kind of import", () => {
    const exercises = [1, 1, 1, 2, 2, 2].map((day, i) => ({ name: `Move ${i}`, sets: 1, reps: "20 sec", restSeconds: 10, day }));
    expect(importPreviewLine(shapeImportResult({ kind: "workout", title: "Six", exercises: exercises.map((e) => ({ ...e, day: 1 })) }))).toMatch(/^6 exercises · \d+ min$/);
    expect(importPreviewLine(shapeImportResult({ kind: "workout", title: "Legs", exercises }))).toBe("2 workouts · 6 exercises");
    expect(importPreviewLine(shapeImportResult({ kind: "meal", title: "Lunch", foods: [{ name: "Rice", amount: 1, unit: "cup", calories: 1293, protein: 191 }] }))).toBe("1,293 cal · 191 g protein");
    expect(importPreviewLine(shapeImportResult({ kind: "meal", title: "Lunch", foods: [{ name: "Rice", amount: 1, unit: "cup" }] }))).toBe("1 food");
  });
  it("puts the name, the line and our own picture in the head, always noindex", () => {
    const head = mealHead("Ab3dEf7h", page(snapshot([food({})])));
    expect(metaOf(head, "og:title")).toBe("Bowl · Pactara");
    expect(metaOf(head, "og:description")).toBe("1,293 cal · 191 g protein");
    expect(metaOf(head, "og:image")).toBe("https://pactara.lovable.app/api/public/og/meal/Ab3dEf7h?v=v1");
    expect(metaOf(head, "robots")).toBe("noindex");
    const reel = importHead("Dg_cYhMx55z", { title: "Six", line: "6 exercises · 3 min" }, true);
    expect([metaOf(reel, "og:title"), metaOf(reel, "og:description"), metaOf(reel, "og:image")]).toEqual(["Six · Pactara", "6 exercises · 3 min", "https://pactara.lovable.app/api/public/og/import/Dg_cYhMx55z"]);
    for (const h of [mealHead("Ab3dEf7h", null), importHead("no", null, false)]) expect([metaOf(h, "og:title"), metaOf(h, "og:image"), metaOf(h, "robots")]).toEqual(["This link isn't available · Pactara", undefined, "noindex"]);
  });
});

describe("drinks and packaged products are servings, whole foods stay pieces", () => {
  it.each(["Premier Protein shakes", "protein shake, vanilla", "Chocolate protein bars", "Orange juice", "Oat milk", "Iced coffee with milk", "Smoothie", "can of tuna", "Greek yogurts", "Energy drink (sugar free)"])("%s", (name) => {
    expect(importFoodAmount({ name, amount: 2, unit: "piece" })).toBe("2 servings");
    expect(importFoodAmount({ name, amount: 1, unit: "piece" })).toBe("1 serving");
    expect(foodAmount(2, "piece", name)).toBe("2 servings");
    expect(foodAmount(2, "cup", name)).toBe("2 cups");
  });
  it.each(["eggs", "banana", "Avocado", "Corn tortillas", "Barbecue chicken thighs", "Milk chocolate", "Coffee cake", "Water chestnuts", "Steak", "Chicken with milk"])("%s", (name) => {
    expect(importFoodAmount({ name, amount: 2, unit: "piece" })).toBe("2 pieces");
    expect(foodAmount(1, "piece", name)).toBe("1 piece");
  });
  it("is right for meals and ideas already stored, without touching a number", () => {
    const stored = snapshot([food({ name: "Premier Protein shakes", amount: 2, unit: "piece" }), food({ name: "Bread", amount: 2, unit: "slice" })]);
    const before = structuredClone(stored);
    expect(mealItems(stored).map((i) => i.amount)).toEqual(["2 servings", "2 slices"]);
    expect(stored).toEqual(before);
    expect(mealItems({ ...stored, foods: [], items: [{ name: "Protein shake", amount: "2 pieces" }, { name: "Egg", amount: "2 pieces" }] }).map((i) => i.amount)).toEqual(["2 servings", "2 pieces"]);
    expect(ideaFoodsLine({ foods: [{ name: "Protein shake", amount: 2, unit: "piece", grams: 600, estimated: true, nutrition: { calories: null, protein: null, carbs: null, fat: null } }] })).toBe("Protein shake ~2 servings");
  });
});

describe("a link opened signed out", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  });
  it("keeps the code until it is saved, and nothing that is not a code", () => {
    setPendingSharedMeal("https://evil.example");
    expect(getPendingSharedMeal()).toBeNull();
    setPendingSharedMeal("Ab3dEf7h");
    expect(getPendingSharedMeal()).toBe("Ab3dEf7h");
    clearPendingSharedMeal();
    expect(getPendingSharedMeal()).toBeNull();
  });
});

describe("the share menu", () => {
  const link = { title: "t", text: "x", url: "https://pactara.lovable.app/meal/Ab3dEf7h" };
  it("copies when the phone refuses the menu, and says nothing special when it is closed", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { share: async () => { throw new DOMException("late", "NotAllowedError"); }, clipboard: { writeText } });
    expect(await shareLink(link)).toBe("copied");
    expect(writeText).toHaveBeenCalledWith(link.url);
    vi.stubGlobal("navigator", { share: async () => { throw new DOMException("closed", "AbortError"); }, clipboard: { writeText } });
    expect(await shareLink(link)).toBe("cancelled");
    vi.unstubAllGlobals();
  });
});
