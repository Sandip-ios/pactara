import { describe, expect, it } from "vitest";
import { MEAL_PLAN_CATALOG } from "../meal-plans/content.server";
import { planDayWords, quizDayWords, withDayWords, withPlanDayWords } from "../meal-plans/recipe-weekdays";
import type { MealPlanContent, MealRecipe } from "../meal-plans/types";
import { savedMealPlan } from "../quiz/saved-plan";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const WEEKDAY = /\b(mon|tues|wednes|thurs|fri|satur|sun)days?\b/i;
const PREP = /(make all 3 jars|make the week's jars|boil a batch) on Sunday/;
const fields = (r: MealRecipe) => [r.servings_note ?? "", ...r.steps, ...r.notes.map((n) => n.text)];
const all = MEAL_PLAN_CATALOG.flatMap((p) => p.recipes.map((r) => ({ at: `${p.slug}/${r.slug}`, r })));

describe("days named in recipes, in the quiz", () => {
  it.each([
    ["Monday to Wednesday", "Day 1 to Day 3"],
    ["Thursday to Saturday", "Day 4 to Day 6"],
    ["one for Saturday's lunch", "one for lunch on Day 6"],
    ["Pack the second serving for Sunday's lunch.", "Pack the second serving for lunch on Day 7."],
    ["Move them to the fridge on Wednesday night for Thursday's and Friday's lunches.", "Move them to the fridge on the night of Day 3 for lunch on Day 4 and Day 5."],
    ["because Monday's lunch is already cooked", "because lunch on Day 1 is already cooked"],
    ["In week 4 it's cooked on Saturday, so", "In week 4 it's cooked on Day 6, so"],
    ["so boil a batch on Sunday.", "so boil a batch the day before Day 1."],
    ["so you can make all 3 jars on Sunday.", "so you can make all 3 jars the day before Day 1."],
    ["so you can make the week's jars on Sunday.", "so you can make the week's jars the day before Day 1."],
  ])("%s", (from, to) => expect(quizDayWords(from)).toBe(to));

  it("no recipe of the catalog keeps a weekday or reads broken", () => {
    const bad: string[] = [];
    let changed = 0;
    for (const { at, r } of all) {
      const before = fields(r);
      fields(withDayWords(r, quizDayWords)).forEach((text, i) => {
        if (text !== before[i]) changed++;
        if (WEEKDAY.test(text) || /Day \d+('s| night)|\bon (on|the day before)\b|lunches on|\b(?<twice>\w+) \k<twice>\b/i.test(text)) bad.push(`${at}: ${text}`);
        if ((text !== before[i]) !== WEEKDAY.test(before[i]!)) bad.push(`${at} changed without a weekday: ${text}`);
        if (PREP.test(before[i]!) !== text.includes("the day before Day 1")) bad.push(`${at} prep: ${text}`);
      });
    }
    expect(bad).toEqual([]);
    expect(changed).toBeGreaterThan(40);
  });
});

describe("days named in recipes, on a member's own plan", () => {
  it("moves with the day the plan started", () => {
    expect(planDayWords("Monday to Wednesday", 4)).toBe("Thursday to Saturday");
    expect(planDayWords("one for Saturday's lunch", 4)).toBe("one for Tuesday's lunch");
    expect(planDayWords("so boil a batch on Sunday.", 4)).toBe("so boil a batch on Wednesday.");
  });

  it("every recipe, for all 7 start days: Monday as written, the others moved, prep the day before", () => {
    // 2027-03-01 is a Monday.
    for (let start = 1; start <= 7; start++) for (const p of MEAL_PLAN_CATALOG) {
      const meals = { slug: p.slug, name: p.name, rhythm: "3-meals", avoid: [], dislikes: [], entries: p.entries };
      const shown = savedMealPlan(p, meals, `2027-03-0${start}`).recipes;
      if (start === 1) { expect(shown).toEqual(p.recipes); continue; }
      p.recipes.forEach((r, k) => {
        const before = fields(r);
        fields(shown[k]!).forEach((text, i) => {
          const was = before[i]!.split(/\b/), now = text.split(/\b/);
          expect(now).toEqual(was.map((w) => (DAYS.includes(w) ? DAYS[(DAYS.indexOf(w) + start - 1) % 7] : w)));
          if (PREP.test(before[i]!)) expect(text).toContain(`on ${DAYS[start - 2]}`);
        });
        expect({ ...shown[k]!, servings_note: null, steps: [], notes: [] }).toEqual({ ...r, servings_note: null, steps: [], notes: [] });
      });
    }
  });

  it("never touches the catalog, which Discover and saved meals read", () => {
    const before = JSON.stringify(MEAL_PLAN_CATALOG);
    all.forEach(({ r }) => { withDayWords(r, quizDayWords); withDayWords(r, (t) => planDayWords(t, 5)); });
    expect(JSON.stringify(MEAL_PLAN_CATALOG)).toBe(before);
  });
});

describe("days named in plan-level text, on a member's own plan", () => {
  const planFields = (p: MealPlanContent) => [
    p.summary,
    ...Object.values(p.details),
    ...p.swaps.flatMap((s) => [s.avoid, s.swap_in]),
  ];
  const moved = (text: string, start: number) => {
    const shifted = text.split(/\b/).map((w) => DAYS.includes(w) ? DAYS[(DAYS.indexOf(w) + start - 1) % 7] : w).join("");
    return start === 1 ? shifted : shifted.replace(/\bWeekend lunches\b/g, `${DAYS[(start + 4) % 7]} and ${DAYS[(start + 5) % 7]} lunches`);
  };

  it("moves Prep with the start weekday, including the Thursday example", () => {
    const shown = withPlanDayWords(MEAL_PLAN_CATALOG[0]!, 4);
    expect(shown.details.prep).toBe("one lunch is cooked on Wednesday and eaten Thursday to Saturday, and a second on Saturday night for Sunday and Monday. Tuesday and Wednesday lunches use dinner leftovers.");
    expect(withPlanDayWords(MEAL_PLAN_CATALOG[0]!, 5).details.prep).toContain("Wednesday and Thursday lunches use dinner leftovers.");
  });

  it("every plan-level text, for all 7 start days: Monday identical, the others shifted", () => {
    for (let start = 1; start <= 7; start++) for (const p of MEAL_PLAN_CATALOG) {
      const shown = withPlanDayWords(p, start);
      expect(planFields(shown)).toEqual(planFields(p).map((text) => moved(text, start)));
      expect(shown.recipes).toEqual(p.recipes);
      if (start === 1) expect(shown).toEqual(p);
      else expect(shown.details.prep).not.toContain("Weekend");
    }
  });
});
