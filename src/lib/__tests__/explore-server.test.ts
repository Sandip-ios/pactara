import { describe, expect, it, vi } from "vitest";

const admin = {
  version: true as boolean,
  meals: [] as { id: string }[],
  rpc: async () => ({ data: admin.version, error: null }),
  from: () => ({
    select: () => ({ eq: () => ({ limit: async () => ({ data: admin.meals, error: null }) }) }),
  }),
};
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: admin }));

import { brandCheckFoods } from "../explore/explore-meals";
import {
  exploreIndex,
  loadExploreMeals,
  loadExploreRecipe,
  recipeMealId,
} from "../explore/explore.server";

type Answers = {
  allergies?: string[] | null;
  restrictions?: string[] | null;
  dislikes?: string[] | null;
};
const USER = "663d727e-70c8-49e0-8bab-65d4049a900e";
function member(opts: {
  birthday?: string | null;
  answers?: Answers;
  failAnswers?: boolean;
  failPrefs?: boolean;
}) {
  const rpc = async (name: string) => {
    if (name === "get_my_app_prefs")
      return opts.failPrefs
        ? { data: null, error: { message: "down" } }
        : { data: [{ birthday: opts.birthday ?? "1990-01-01" }], error: null };
    if (name === "get_my_plan_answers")
      return opts.failAnswers
        ? { data: null, error: { message: "down" } }
        : { data: opts.answers ? [opts.answers] : [], error: null };
    return { data: null, error: { message: "unknown" } };
  };
  return { userId: USER, supabase: { rpc } as never };
}
const index = exploreIndex();

describe("the wall's meals for a member", () => {
  it("sends everything, with numbers, to an adult who avoids nothing", async () => {
    const res = await loadExploreMeals(member({}));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.teen).toBe(false);
    expect(res.meals).toHaveLength(512);
    expect(res.meals.every((m) => typeof m.k === "number" && typeof m.p === "number")).toBe(true);
  });
  it("never sends a meal that is not cleared for everything they avoid", async () => {
    for (const avoid of [
      { allergies: ["Peanuts", "Dairy"], restrictions: [] },
      { allergies: [], restrictions: ["Halal"] },
      { allergies: ["Gluten", "Soy", "Eggs"], restrictions: ["Kosher"] },
    ]) {
      const res = await loadExploreMeals(member({ answers: avoid }));
      expect(res.ok).toBe(true);
      if (!res.ok) continue;
      const all = [...avoid.allergies, ...avoid.restrictions];
      expect(res.meals.length).toBeGreaterThan(0);
      for (const m of res.meals)
        for (const a of all)
          expect(index.get(m.s)!.labels.contains, `${m.s} / ${a}`).not.toContain(a);
      const expected = [...index.values()].filter((x) =>
        all.every((a) => !x.labels.contains.includes(a)),
      ).length;
      expect(res.meals).toHaveLength(expected);
    }
    const peanutDairy = await loadExploreMeals(
      member({ answers: { allergies: ["Peanuts", "Dairy"], restrictions: [] } }),
    );
    expect(peanutDairy.ok && peanutDairy.meals.length).toBe(298);
  });
  it("hides foods they said they don't like", async () => {
    const res = await loadExploreMeals(
      member({ answers: { allergies: [], restrictions: [], dislikes: ["Mushrooms"] } }),
    );
    expect(res.ok && res.meals.some((m) => /mushroom/i.test(m.n))).toBe(false);
    expect(res.ok && res.meals.length).toBeLessThan(512);
  });
  it("under 18: no calories or protein anywhere in what is sent", async () => {
    const res = await loadExploreMeals(member({ birthday: "2012-03-01" }));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.teen).toBe(true);
    expect(res.meals).toHaveLength(512);
    for (const m of res.meals) {
      expect(m).not.toHaveProperty("k");
      expect(m).not.toHaveProperty("p");
    }
  });
  it("answers or settings that cannot be loaded give no meals at all, never an unfiltered list", async () => {
    expect(await loadExploreMeals(member({ failAnswers: true }))).toEqual({ ok: false });
    expect(await loadExploreMeals(member({ failPrefs: true }))).toEqual({ ok: false });
  });
  it("marks the recipes the member saved", async () => {
    admin.meals = [{ id: await recipeMealId(USER, "berry-protein-oats") }];
    const res = await loadExploreMeals(member({}));
    admin.meals = [];
    expect(res.ok && res.meals.filter((m) => m.h).map((m) => m.s)).toEqual(["berry-protein-oats"]);
  });
});

describe("one recipe by its address", () => {
  it("is not given to a member it is not cleared for, and throws rather than guess when their answers cannot be read", async () => {
    expect(
      await loadExploreRecipe(
        member({ answers: { allergies: ["Dairy"], restrictions: [] } }),
        "cottage-cheese-with-pineapple",
      ),
    ).toBeNull();
    expect(
      (await loadExploreRecipe(member({}), "cottage-cheese-with-pineapple"))?.recipe.name,
    ).toBe("Cottage cheese with pineapple");
    expect(await loadExploreRecipe(member({}), "not-a-recipe")).toBeNull();
    await expect(
      loadExploreRecipe(member({ failAnswers: true }), "cottage-cheese-with-pineapple"),
    ).rejects.toThrow();
  });
  it("comes without numbers for under 18, and with the wall's numbers for adults", async () => {
    const teen = await loadExploreRecipe(
      member({ birthday: "2012-03-01" }),
      "grilled-chicken-with-baby-potatoes-and-broccoli",
    );
    expect(teen?.canSeeNutrition).toBe(false);
    expect(teen?.recipe).not.toHaveProperty("kcal");
    expect(teen?.recipe).not.toHaveProperty("protein_g");
    const adult = await loadExploreRecipe(
      member({}),
      "grilled-chicken-with-baby-potatoes-and-broccoli",
    );
    const wall = index.get("grilled-chicken-with-baby-potatoes-and-broccoli")!.wall;
    expect([adult?.recipe.kcal, adult?.recipe.protein_g]).toEqual([wall.k, wall.p]);
  });
});

describe("the Check the label line", () => {
  const withNote = [...index.values()].filter((x) => brandCheckFoods(x.recipe).length);
  const notesOf = async (slug: string, answers: Answers) =>
    (await loadExploreRecipe(member({ answers }), slug))?.recipe.notes ?? [];
  it("is added on the server only for members with an allergy or restriction saved", async () => {
    const x = withNote.find((r) => !r.labels.contains.length)!;
    const line = {
      label: "Check the label",
      text: expect.stringMatching(/ can vary by brand, so make sure it fits what you avoid\.$/),
    };
    expect(await notesOf(x.recipe.slug, { allergies: ["Peanuts"] })).toContainEqual(line);
    expect(await notesOf(x.recipe.slug, { restrictions: ["Halal"] })).toContainEqual(line);
    expect(await notesOf(x.recipe.slug, {})).toEqual(x.recipe.notes);
    expect(await notesOf(x.recipe.slug, { dislikes: ["Olives"] })).toEqual(x.recipe.notes);
  });
  it("reaches this many recipes (a change here must be looked at)", () => {
    expect(withNote).toHaveLength(53);
  });
});
