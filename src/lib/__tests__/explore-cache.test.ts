import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import {
  EXPLORE_RECHECK,
  exploreMealsKey,
  exploreRecipeKey,
  forgetExploreMeals,
} from "../explore/explore-cache";

const SRC = join(__dirname, "..", "..");
function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      if (name !== "__tests__" && name !== "node_modules") sources(path, out);
    } else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) && !name.endsWith(".gen.ts"))
      out.push(path);
  }
  return out;
}
const files = sources(SRC).map((path) => ({
  file: relative(SRC, path).replace(/\\/g, "/"),
  text: readFileSync(path, "utf8"),
}));
const filesWith = (re: RegExp) =>
  files
    .filter((f) => re.test(f.text))
    .map((f) => f.file)
    .sort();

describe("every save of allergies, restrictions or disliked foods forgets New Discover's meals", () => {
  // The only code that writes the answers. A new writer must be added here AND its callers below.
  it("the answers are written in one place on the server", () => {
    expect(
      filesWith(/from\(\s*["'`]plan_answers["'`]\s*\)\s*\.\s*(?:upsert|update|insert|delete)\b/),
    ).toEqual(["lib/plan-answers.server.ts"]);
    expect(filesWith(/\bsavePlanAnswers\(/)).toEqual([
      "lib/plan-answers.functions.ts",
      "lib/plan-answers.server.ts",
      "lib/plan-setup.server.ts",
    ]);
    expect(filesWith(/\bsavePlanSetupFor\(/)).toEqual([
      "lib/plan-setup.functions.ts",
      "lib/plan-setup.server.ts",
    ]);
  });
  it("which the app reaches only through these two server calls", () => {
    expect(filesWith(/createServerFn[\s\S]*\bsavePlanAnswers\(/)).toEqual([
      "lib/plan-answers.functions.ts",
    ]);
    expect(filesWith(/createServerFn[\s\S]*\bsavePlanSetupFor\(/)).toEqual([
      "lib/plan-setup.functions.ts",
    ]);
  });
  it("and every screen or hook that makes one of those calls forgets the meals afterwards", () => {
    const callers = files.filter((f) =>
      /import\s*\{[^}]*\b(?:saveMyPlanAnswers|savePlanSetup)\b[^}]*\}\s*from/.test(f.text),
    );
    expect(callers.map((f) => f.file).sort()).toEqual([
      "components/redesign/plan-setup/PlanSetupSignedIn.tsx",
      "components/redesign/week/ChangePlan.tsx",
      "hooks/use-meal-plans.ts",
    ]);
    for (const f of callers)
      expect(f.text, `${f.file} saves answers without forgetExploreMeals`).toMatch(
        /\bforgetExploreMeals\(/,
      );
  });
});

describe("forgetExploreMeals", () => {
  const filled = () => {
    const qc = new QueryClient();
    qc.setQueryData(exploreMealsKey("a"), { ok: true, teen: false, meals: [{ s: "old" }] });
    qc.setQueryData(exploreRecipeKey("a", "berry-protein-oats"), { recipe: {} });
    qc.setQueryData(exploreRecipeKey("a", "beef-chili"), { recipe: {} });
    qc.setQueryData(["my-meals"], [1]);
    return qc;
  };
  it("removes the list and every recipe, and nothing else", () => {
    const qc = filled();
    forgetExploreMeals(qc);
    expect(qc.getQueryData(exploreMealsKey("a"))).toBeUndefined();
    expect(qc.getQueryData(exploreRecipeKey("a", "berry-protein-oats"))).toBeUndefined();
    expect(qc.getQueryData(exploreRecipeKey("a", "beef-chili"))).toBeUndefined();
    expect(qc.getQueryCache().findAll({ queryKey: ["explore-meals"] })).toHaveLength(0);
    expect(qc.getQueryData(["my-meals"])).toEqual([1]);
  });
  it("a screen that is open goes back to loading: the old list is not shown while the new one loads", async () => {
    const qc = filled();
    let release: (v: unknown) => void = () => {};
    const observer = new QueryObserver(qc, {
      queryKey: exploreMealsKey("a"),
      queryFn: () => new Promise((r) => (release = r)),
      staleTime: Infinity,
    });
    const seen: unknown[] = [];
    const stop = observer.subscribe((r) => seen.push(r.data));
    expect(observer.getCurrentResult().data).toBeTruthy();
    forgetExploreMeals(qc);
    await Promise.resolve();
    expect(observer.getCurrentResult().data).toBeUndefined();
    expect(observer.getCurrentResult().isPending).toBe(true);
    release({ ok: true, teen: false, meals: [{ s: "new" }] });
    await new Promise((r) => setTimeout(r, 0));
    expect(observer.getCurrentResult().data).toEqual({
      ok: true,
      teen: false,
      meals: [{ s: "new" }],
    });
    expect(
      seen.filter((d) => d && (d as { meals: { s: string }[] }).meals[0]!.s === "old"),
    ).toHaveLength(0);
    stop();
  });
  it("lists are kept per member and checked again on every open", () => {
    expect(exploreMealsKey("a")).not.toEqual(exploreMealsKey("b"));
    expect(exploreRecipeKey("a", "x")).not.toEqual(exploreRecipeKey("b", "x"));
    expect(EXPLORE_RECHECK).toEqual({ staleTime: 0, refetchOnMount: "always" });
  });
});
