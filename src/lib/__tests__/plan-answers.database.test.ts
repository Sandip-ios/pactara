import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadPlanAnswers, savePlanAnswers } from "../plan-answers.server";
import { preferenceGroups } from "../plan-preferences";

const base = "http://127.0.0.1:8001";
const accounts: { id: string; client: SupabaseClient }[] = [];
const key = () => { const k = process.env["SUPABASE_SERVICE_ROLE_KEY"]; if (!k) throw new Error("Draft credential unavailable"); return k; };
const admin = () => createClient(base, key(), { auth: { persistSession: false, autoRefreshToken: false } });
async function request(path: string, body: unknown) {
  const r = await fetch(base + path, { method: "POST", headers: { apikey: key(), Authorization: `Bearer ${key()}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error("Test setup unavailable");
  return r.json();
}
const ctx = (i: number) => ({ userId: accounts[i]!.id, supabase: accounts[i]!.client });

describe.skipIf(!process.env["PGHOST"] || !process.env["SUPABASE_SERVICE_ROLE_KEY"])("Plan answers privacy and under-18 rules", () => {
  beforeAll(async () => {
    for (let i = 0; i < 3; i++) {
      const email = `mp-test-${randomUUID()}@example.com`; const password = randomUUID();
      const u = await request("/auth/v1/admin/users", { email, password, email_confirm: true });
      const s = await request("/auth/v1/token?grant_type=password", { email, password });
      accounts.push({ id: u.id, client: createClient(base, key(), { global: { headers: { Authorization: `Bearer ${s.access_token}` } }, auth: { persistSession: false, autoRefreshToken: false } }) });
      await admin().from("profiles").update({ birthday: i === 2 ? "2012-01-01" : "1996-01-01" }).eq("id", u.id);
    }
    await savePlanAnswers(ctx(0), { meal_goal: "build-muscle", diet: "keto", allergies: ["Peanuts"], restrictions: [], dislikes: ["Olives"], meal_rhythm: "16-8" });
  }, 30000);
  afterAll(async () => { for (const a of accounts) await admin().auth.admin.deleteUser(a.id); });

  it("owner reads their own answers", async () => {
    const { answers } = await loadPlanAnswers(ctx(0));
    expect(answers.allergies).toEqual(["Peanuts"]);
    expect(answers.diet).toBe("keto");
  });
  it("nobody else can read, write or overwrite them", async () => {
    const other = ctx(1).supabase;
    expect((await other.from("plan_answers").select("*").eq("user_id", ctx(0).userId)).data ?? []).toEqual([]);
    expect((await other.rpc("get_my_plan_answers")).data ?? []).toEqual([]);
    expect((await other.from("plan_answers").insert({ user_id: ctx(0).userId, diet: "vegan" })).error).not.toBeNull();
    await other.from("plan_answers").update({ diet: "vegan" }).eq("user_id", ctx(0).userId);
    expect((await loadPlanAnswers(ctx(0))).answers.diet).toBe("keto");
  });
  it("anonymous callers cannot read answers", async () => {
    const anon = createClient(base, process.env["SUPABASE_ANON_KEY"] ?? process.env["SUPABASE_PUBLISHABLE_KEY"] ?? "", { auth: { persistSession: false } });
    expect((await anon.from("plan_answers").select("*")).data ?? []).toEqual([]);
  });
  it("under 18 is refused on the server and in the database", async () => {
    await expect(savePlanAnswers(ctx(2), { meal_goal: "lose-fat" })).rejects.toThrow();
    await expect(savePlanAnswers(ctx(2), { diet: "keto" })).rejects.toThrow();
    await expect(savePlanAnswers(ctx(2), { meal_rhythm: "16-8" })).rejects.toThrow();
    expect((await ctx(2).supabase.from("plan_answers").upsert({ user_id: ctx(2).userId, diet: "keto" })).error).not.toBeNull();
    const ok = await savePlanAnswers(ctx(2), { meal_goal: "eat-healthier", diet: "vegan", meal_rhythm: "3-meals" });
    expect(ok.teen).toBe(true);
    expect(ok.answers.meal_goal).toBe("eat-healthier");
  });
  it("members only read the published meal plan catalog", async () => {
    const published = await admin().from("meal_plans").select("id").eq("published", true).order("id");
    const visible = await ctx(0).supabase.from("meal_plans").select("id,published").order("id");
    expect(visible.error).toBeNull();
    expect(visible.data?.map(({ id }) => ({ id }))).toEqual(published.data);
    expect(visible.data?.every(p => p.published)).toBe(true);
  });
  it("saving Eating goal leaves Training goal unchanged", async () => {
    await savePlanAnswers(ctx(0), { workout_goal: "run", meal_goal: "build-muscle" });
    await savePlanAnswers(ctx(0), { meal_goal: "eat-healthier" });
    const { answers } = await loadPlanAnswers(ctx(0));
    expect(answers.workout_goal).toBe("run");
    expect(answers.meal_goal).toBe("eat-healthier");
    expect(preferenceGroups(answers)[0]?.rows).toHaveLength(2);
  });
  it("matching saved goals collapse back to one row without changing the other goal", async () => {
    await savePlanAnswers(ctx(0), { workout_goal: "muscle", meal_goal: "eat-healthier" });
    expect(preferenceGroups((await loadPlanAnswers(ctx(0))).answers)[0]?.rows).toHaveLength(2);
    await savePlanAnswers(ctx(0), { meal_goal: "build-muscle" });
    const { answers } = await loadPlanAnswers(ctx(0));
    expect(answers.workout_goal).toBe("muscle");
    expect(answers.meal_goal).toBe("build-muscle");
    expect(preferenceGroups(answers)[0]?.rows).toHaveLength(1);
  });
});
