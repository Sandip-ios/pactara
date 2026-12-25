import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import catalog from "../meal-plans/catalog.json";
import { recipeIsDrink, recipePhotoUrl } from "../meal-plans/recipe-photos";

const DIR = join(process.cwd(), "public", "meal-photos");
const slugs = [...new Set((catalog as { recipes: { slug: string }[] }[]).flatMap((p) => p.recipes.map((r) => r.slug)))];

describe("recipe photos", () => {
  it("has exactly one photo file per catalog recipe", () => {
    expect(slugs).toHaveLength(512);
    for (const slug of slugs) {
      const url = recipePhotoUrl(slug);
      expect(url, slug).toBe(`/meal-photos/${slug}.webp`);
      expect(existsSync(join(DIR, `${slug}.webp`)), slug).toBe(true);
    }
    expect(readdirSync(DIR).filter((f) => f.endsWith(".webp")).sort()).toEqual(slugs.map((s) => `${s}.webp`).sort());
  });
  it("gives null for an unknown recipe, so the old look stays", () => {
    expect(recipePhotoUrl("not-a-recipe")).toBeNull();
    expect(recipePhotoUrl(null)).toBeNull();
  });
  it("knows which photos are drinks in a glass", () => {
    const names = new Map((catalog as { recipes: { slug: string; name: string }[] }[]).flatMap((p) => p.recipes.map((r) => [r.slug, r.name] as const)));
    const drinks = [...names].filter(([, n]) => recipeIsDrink(n)).map(([s]) => s).sort();
    expect(drinks).toEqual(["chocolate-milk", "pea-protein-shake", "pea-protein-shake-with-banana", "soy-milk-smoothie", "whey-shake-with-banana", "whey-shake-with-berries", "yogurt-smoothie-with-oats-berries-and-whey"].sort());
  });
});
